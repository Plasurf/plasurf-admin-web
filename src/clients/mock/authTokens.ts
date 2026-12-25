import { hasPermission } from '../../domain/permissions';
import type { MockAdminRecord, MockState, MockTokenPurpose, MockTokenRecord } from './store';

/** 링크 유효 시간: 초대는 활성화부터 24시간, 재설정은 발급부터 30분. design/authentication.md */
const TOKEN_TTL_MS: Record<MockTokenPurpose, number> = {
  INVITATION: 24 * 60 * 60 * 1000,
  PASSWORD_RESET: 30 * 60 * 1000,
};
/**
 * 접수 결과가 확정되기까지 걸리는 시간 (mock).
 * 실제 서버는 5초 안에 접수를 확인하지 못하면 unknown으로 둔다 (design/authentication.md#초대-메일-접수-확인).
 */
const DELIVERY_CONFIRM_MS = 5_000;
const DELIVERY_RESOLVE_MS = { accepted: 2_000, failed: 1_500, unknown: DELIVERY_CONFIRM_MS } as const;

export function isUnused(token: MockTokenRecord) {
  return !token.consumedAt && !token.revokedAt;
}

const toIso = (ms: number) => new Date(ms).toISOString();

/** 조건에 맞는 미사용(소비·폐기 전) 링크를 at 시각으로 폐기한다. */
export function revokeUnusedTokens(draft: MockState, at: number, match: (token: MockTokenRecord) => boolean) {
  for (const token of draft.tokens) if (isUnused(token) && match(token)) token.revokedAt = toIso(at);
}

/**
 * 토큰 발급.
 * - 재설정: 같은 계정의 미사용 재설정 링크를 폐기하고 바로 쓸 수 있는 링크를 만든다.
 * - 초대: 새 발송 시도를 등록한다. 아직 활성화되지 않은 이전 시도는 폐기하지만,
 *   이미 활성화된 링크는 새 시도의 접수가 확인될 때까지(settleInvitations) 원래 만료 시각까지 쓸 수 있다.
 * 반환값: 메일 발송 접수 여부 (발송 실패 장애 주입 시 false)
 */
export function issueToken(
  draft: MockState,
  now: number,
  adminId: string,
  purpose: MockTokenPurpose,
  issuedByAdminId: string | null,
): boolean {
  const admin = draft.admins.find((a) => a.id === adminId);
  if (!admin) return false;
  const invitation = purpose === 'INVITATION';
  if (invitation) settleInvitations(draft, now);
  revokeUnusedTokens(
    draft,
    now,
    (t) => t.adminId === adminId && t.purpose === purpose && (!invitation || !t.activatedAt),
  );
  // 발송 서비스의 접수 결과는 조금 뒤에 확정된다. 확인 시한 안에 답이 없으면 unknown.
  const outcome = draft.emailDeliveryOutcome;
  const resolveAt = toIso(now + DELIVERY_RESOLVE_MS[outcome]);
  const token: MockTokenRecord = {
    id: crypto.randomUUID(),
    token: crypto.randomUUID().replaceAll('-', ''),
    adminId,
    purpose,
    issuedByAdminId,
    issuedAt: toIso(now),
    expiresAt: invitation ? null : toIso(now + TOKEN_TTL_MS[purpose]),
    activatedAt: invitation ? null : toIso(now),
    ...(invitation && { delivery: { outcome, resolveAt, settled: false } }),
    consumedAt: null,
    revokedAt: null,
  };
  draft.tokens.push(token);
  if (invitation) admin.invitationDelivery = { requestedAt: toIso(now), outcome, resolveAt };
  // 발송이 실패하면 메일이 나가지 않는다. 확인 불가(unknown)는 메일이 나갔을 수도 있지만 링크는 활성화되지 않는다.
  if (outcome === 'failed') return false;
  draft.outbox.push({ id: crypto.randomUUID(), to: admin.email, tokenId: token.id, sentAt: toIso(now) });
  return true;
}

/** 결과를 확정할 시각이 지난 초대 발송 시도가 있는지(상태를 바꾸지 않는다) */
export function hasDueInvitations(state: MockState, now: number): boolean {
  return state.tokens.some((t) => t.delivery && !t.delivery.settled && Date.parse(t.delivery.resolveAt) <= now);
}

/**
 * 초대 발송 결과 반영. 확정 시각이 지난 시도를 확정 순서대로 처리한다.
 * 접수(accepted)가 확인되고 계정이 여전히 INVITED이며 발급자에게 초대 권한이 있으면
 * 새 링크를 활성화(활성화부터 24시간)하고 기존 활성 링크를 폐기한다. 실패·확인 불가는 활성화하지 않는다.
 * 새 시도가 시작되며 폐기된 시도는 늦게 결과가 와도 활성화하지 않는다.
 * 반환값: 바꾼 것이 있는지
 */
export function settleInvitations(draft: MockState, now: number): boolean {
  const due = draft.tokens
    .filter((t) => t.delivery && !t.delivery.settled && Date.parse(t.delivery.resolveAt) <= now)
    .sort((a, b) => a.delivery!.resolveAt.localeCompare(b.delivery!.resolveAt));
  for (const token of due) {
    token.delivery!.settled = true;
    if (token.delivery!.outcome !== 'accepted' || !isUnused(token)) continue;
    const admin = draft.admins.find((a) => a.id === token.adminId);
    if (admin?.status !== 'INVITED') continue;
    if (token.issuedByAdminId) {
      const issuer = draft.admins.find((a) => a.id === token.issuedByAdminId);
      if (!issuer || !hasPermission(issuer.roleCodes, 'admins:manage')) continue;
    }
    const at = Date.parse(token.delivery!.resolveAt);
    revokeUnusedTokens(draft, at, (t) => t.adminId === token.adminId && t.purpose === 'INVITATION' && !!t.activatedAt);
    token.activatedAt = toIso(at);
    token.expiresAt = toIso(at + TOKEN_TTL_MS.INVITATION);
  }
  return due.length > 0;
}

/** 표시 중인 초대 링크: 활성화된 미사용·미폐기 링크(만료돼도 보여준다) */
export function activeInvitation(state: MockState, adminId: string): MockTokenRecord | undefined {
  return state.tokens.find((t) => t.adminId === adminId && t.purpose === 'INVITATION' && t.activatedAt && isUnused(t));
}

/** 초대 메일 발송 상태 응답 */
export function invitationDeliveryView(admin: MockAdminRecord, now: number) {
  const delivery = admin.invitationDelivery;
  if (!delivery) return null;
  // mock의 시도는 5초 안에 확정되므로, 서버 중단으로 1분 넘게 pending에 남는 경우(unknown으로 응답)는 재현하지 않는다.
  return Date.parse(delivery.resolveAt) > now
    ? { status: 'pending' as const, updatedAt: delivery.requestedAt }
    : { status: delivery.outcome, updatedAt: delivery.resolveAt };
}

/** 토큰의 현재 상태(개발 패널 표시용) */
export function mockTokenStatus(
  token: MockTokenRecord,
  now = Date.now(),
): '사용됨' | '폐기됨' | '만료됨' | '활성화 전' | '유효' {
  if (token.consumedAt) return '사용됨';
  if (token.revokedAt) return '폐기됨';
  if (!token.activatedAt || !token.expiresAt) return '활성화 전';
  if (Date.parse(token.expiresAt) <= now) return '만료됨';
  return '유효';
}

/** 메일 링크. 토큰은 프래그먼트에 담는다 (design/authentication.md#관리자-이메일-링크) */
export function mockTokenPath(token: MockTokenRecord): string {
  const base = token.purpose === 'INVITATION' ? '/invitation' : '/password-reset/confirm';
  return `${base}#token=${encodeURIComponent(token.token)}`;
}
