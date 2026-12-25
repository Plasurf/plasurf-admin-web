import type { AdminSession, RoleCode } from '../../domain/admin';
import { EMAIL_PATTERN, normalizeEmail } from '../../domain/adminAccounts';
import { checkPasswordLength } from '../../domain/password';
import { hasPermission, type Permission } from '../../domain/permissions';
import { ApiError } from '../errors';
import type {
  MockAdminRecord,
  MockLoginThrottle,
  MockSessionRecord,
  MockState,
  MockStore,
  MockTokenPurpose,
  MockTokenRecord,
} from './store';

/** 모든 mock 계정의 공통 비밀번호 (15자 이상) */
export const MOCK_PASSWORD = 'plasurf admin 2026';

/** 서버의 흔한·유출 비밀번호 목록을 흉내 낸다. */
export const MOCK_COMMON_PASSWORDS = ['123456789012345', 'password1234567', 'qwertyuiopasdfg', 'aaaaaaaaaaaaaaa'];

/** 관리자 세션: 마지막 유효한 요청부터 30분(유휴), 로그인부터 최대 8시간(절대). design/api/admin.md */
const SESSION_IDLE_MS = 30 * 60 * 1000;
/** 재설정 요청 한도. design/authentication.md#비밀번호-재설정-요청-한도 */
const RESET_WINDOW_MS = 60 * 60 * 1000;
const RESET_SOURCE_LIMIT = 10;
const RESET_EMAIL_LIMIT = 3;
const SESSION_ABSOLUTE_MS = 8 * 60 * 60 * 1000;
/** 링크 유효 시간: 초대는 활성화부터 24시간, 재설정은 발급부터 30분. design/authentication.md */
const TOKEN_TTL_MS: Record<MockTokenPurpose, number> = {
  INVITATION: 24 * 60 * 60 * 1000,
  PASSWORD_RESET: 30 * 60 * 1000,
};
/**
 * 관리자 로그인 실패 제한 (design/authentication.md#로그인-실패-제한)
 * 15분 집계 구간 안에 기준 횟수만큼 실패하면 차단한다. 반복 차단마다 대기시간을 두 배로 늘린다.
 */
const MINUTE = 60_000;
export const LOGIN_THROTTLE_RULES = {
  account: { limit: 5, windowMs: 15 * MINUTE, firstBlockMs: 5 * MINUTE, maxBlockMs: 30 * MINUTE },
  source: { limit: 20, windowMs: 15 * MINUTE, firstBlockMs: 15 * MINUTE, maxBlockMs: 60 * MINUTE },
} as const;
const THROTTLE_ROW_TTL_MS = 24 * 60 * MINUTE;
/** mock은 브라우저 하나를 접속 출처 하나로 본다. */
export const SOURCE_THROTTLE_KEY = 'source';
export const accountThrottleKey = (email: string) => `account:${email}`;

/** 만료된 행은 없는 것으로 본다. */
function liveThrottle(row: MockLoginThrottle | undefined, at: number): MockLoginThrottle | undefined {
  return row && row.expiresAt > at ? row : undefined;
}

/** 실패 한 번을 집계한다. 기준에 닿으면 차단하고 failureCount를 0으로 돌린다. */
function recordLoginFailure(
  row: MockLoginThrottle | undefined,
  rule: (typeof LOGIN_THROTTLE_RULES)[keyof typeof LOGIN_THROTTLE_RULES],
  at: number,
): MockLoginThrottle {
  const next: MockLoginThrottle = row
    ? { ...row }
    : { windowStartedAt: at, failureCount: 0, penaltyLevel: 0, blockedUntil: null, expiresAt: at };
  if (at - next.windowStartedAt >= rule.windowMs) {
    next.windowStartedAt = at;
    next.failureCount = 0;
  }
  next.failureCount += 1;
  if (next.failureCount >= rule.limit) {
    next.blockedUntil = at + Math.min(rule.firstBlockMs * 2 ** next.penaltyLevel, rule.maxBlockMs);
    next.penaltyLevel += 1;
    next.failureCount = 0;
  }
  next.expiresAt = Math.max(at + THROTTLE_ROW_TTL_MS, next.blockedUntil ?? 0);
  return next;
}

const OWNER_ID = '00000000-0000-4000-8000-000000000001';
const SUPER_ID = '00000000-0000-4000-8000-000000000002';
const INVITED_ID = '00000000-0000-4000-8000-000000000003';

export function isUnused(token: MockTokenRecord) {
  return !token.consumedAt && !token.revokedAt;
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
  const iso = (ms: number) => new Date(ms).toISOString();
  const invitation = purpose === 'INVITATION';
  if (invitation) settleInvitations(draft, now);
  for (const token of draft.tokens) {
    if (token.adminId !== adminId || token.purpose !== purpose || !isUnused(token)) continue;
    if (!invitation || !token.activatedAt) token.revokedAt = iso(now);
  }
  // 발송 서비스의 접수 결과는 조금 뒤에 확정된다. 확인 시한 안에 답이 없으면 unknown.
  const outcome = draft.emailDeliveryOutcome;
  const resolveAt = iso(now + DELIVERY_RESOLVE_MS[outcome]);
  const token: MockTokenRecord = {
    id: crypto.randomUUID(),
    token: crypto.randomUUID().replaceAll('-', ''),
    adminId,
    purpose,
    issuedByAdminId,
    issuedAt: iso(now),
    expiresAt: invitation ? null : iso(now + TOKEN_TTL_MS[purpose]),
    activatedAt: invitation ? null : iso(now),
    ...(invitation && { delivery: { outcome, resolveAt, settled: false } }),
    consumedAt: null,
    revokedAt: null,
  };
  draft.tokens.push(token);
  if (invitation) admin.invitationDelivery = { requestedAt: iso(now), outcome, resolveAt };
  // 발송이 실패하면 메일이 나가지 않는다. 확인 불가(unknown)는 메일이 나갔을 수도 있지만 링크는 활성화되지 않는다.
  if (outcome === 'failed') return false;
  draft.outbox.push({ id: crypto.randomUUID(), to: admin.email, tokenId: token.id, sentAt: iso(now) });
  return true;
}

/**
 * 초대 발송 결과 반영. 확정 시각이 지난 시도를 확정 순서대로 처리한다.
 * 접수(accepted)가 확인되고 계정이 여전히 INVITED이며 발급자에게 초대 권한이 있으면
 * 새 링크를 활성화(활성화부터 24시간)하고 기존 활성 링크를 폐기한다. 실패·확인 불가는 활성화하지 않는다.
 * 새 시도가 시작되며 폐기된 시도는 늦게 결과가 와도 활성화하지 않는다.
 * 반환값: 바꾼 것이 있는지
 */
/** 결과를 확정할 시각이 지난 초대 발송 시도가 있는지(상태를 바꾸지 않는다) */
export function hasDueInvitations(state: MockState, now: number): boolean {
  return state.tokens.some((t) => t.delivery && !t.delivery.settled && Date.parse(t.delivery.resolveAt) <= now);
}

export function settleInvitations(draft: MockState, now: number): boolean {
  const iso = (ms: number) => new Date(ms).toISOString();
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
    for (const other of draft.tokens) {
      if (other.adminId === token.adminId && other.purpose === 'INVITATION' && other.activatedAt && isUnused(other)) {
        other.revokedAt = iso(at);
      }
    }
    token.activatedAt = iso(at);
    token.expiresAt = iso(at + TOKEN_TTL_MS.INVITATION);
  }
  return due.length > 0;
}

function pruneThrottles(draft: MockState, at: number) {
  for (const [key, row] of Object.entries(draft.throttles)) if (row.expiresAt <= at) delete draft.throttles[key];
}

/** 표시 중인 초대 링크: 활성화된 미사용·미폐기 링크(만료돼도 보여준다) */
export function activeInvitation(state: MockState, adminId: string): MockTokenRecord | undefined {
  return state.tokens.find((t) => t.adminId === adminId && t.purpose === 'INVITATION' && t.activatedAt && isUnused(t));
}

/**
 * 접수 결과가 확정되기까지 걸리는 시간 (mock).
 * 실제 서버는 5초 안에 접수를 확인하지 못하면 unknown으로 둔다 (design/authentication.md#초대-메일-접수-확인).
 */
const DELIVERY_CONFIRM_MS = 5_000;
const DELIVERY_RESOLVE_MS = { accepted: 2_000, failed: 1_500, unknown: DELIVERY_CONFIRM_MS } as const;

/** 초대 메일 발송 상태 응답 */
export function invitationDeliveryView(admin: MockAdminRecord, now: number) {
  const delivery = admin.invitationDelivery;
  if (!delivery) return null;
  // mock의 시도는 5초 안에 확정되므로, 서버 중단으로 1분 넘게 pending에 남는 경우(unknown으로 응답)는 재현하지 않는다.
  return Date.parse(delivery.resolveAt) > now
    ? { status: 'pending' as const, updatedAt: delivery.requestedAt }
    : { status: delivery.outcome, updatedAt: delivery.resolveAt };
}

/** 역할 부여 이력 한 행을 남긴다. */
export function recordRoleGrant(
  draft: MockState,
  now: number,
  adminId: string,
  roleCode: RoleCode,
  actorId: string | null,
) {
  draft.roleAssignments.push({
    id: crypto.randomUUID(),
    adminId,
    roleCode,
    grantedBy: actorId,
    grantedAt: new Date(now).toISOString(),
    revokedBy: null,
    revokedAt: null,
  });
}

/**
 * 역할을 바꾼다. 부여는 새 이력 행, 해제는 현재 행에 해제자·시각을 남긴다(계정과 이력은 유지).
 * 초대 권한을 잃으면 그 관리자가 보낸 미사용 초대 링크를 폐기한다.
 */
export function applyRoleChange(
  draft: MockState,
  now: number,
  adminId: string,
  roleCodes: RoleCode[],
  actorId: string | null,
) {
  const admin = draft.admins.find((a) => a.id === adminId);
  if (!admin) return;
  for (const role of roleCodes.filter((r) => !admin.roleCodes.includes(r))) {
    recordRoleGrant(draft, now, adminId, role, actorId);
  }
  for (const role of admin.roleCodes.filter((r) => !roleCodes.includes(r))) {
    const current = draft.roleAssignments.find((a) => a.adminId === adminId && a.roleCode === role && !a.revokedAt);
    if (current) {
      current.revokedAt = new Date(now).toISOString();
      current.revokedBy = actorId;
    }
  }
  admin.roleCodes = roleCodes;
  if (hasPermission(roleCodes, 'admins:manage')) return;
  for (const token of draft.tokens) {
    if (token.purpose === 'INVITATION' && token.issuedByAdminId === adminId && isUnused(token)) {
      token.revokedAt = new Date(now).toISOString();
    }
  }
}

export function seedAuthState(
  now: number,
): Pick<
  MockState,
  | 'admins'
  | 'roleAssignments'
  | 'sessions'
  | 'currentSessionId'
  | 'throttles'
  | 'resetRequestLog'
  | 'tokens'
  | 'outbox'
  | 'emailDeliveryOutcome'
> {
  const admin = (id: string, email: string, status: MockAdminRecord['status'], roleCodes: RoleCode[]) => ({
    id,
    email,
    password: MOCK_PASSWORD,
    status,
    roleCodes,
    createdAt: '2026-11-01T00:00:00.000Z',
    activatedAt: status === 'ACTIVE' ? '2026-11-01T01:00:00.000Z' : null,
  });
  const assignment = (
    n: number,
    adminId: string,
    roleCode: RoleCode,
    grantedBy: string | null,
    grantedAt: string,
    revokedBy: string | null = null,
    revokedAt: string | null = null,
  ) => ({
    id: `37000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    adminId,
    roleCode,
    grantedBy,
    grantedAt,
    revokedBy,
    revokedAt,
  });
  const seeded = {
    admins: [
      admin(OWNER_ID, 'owner@plasurf.test', 'ACTIVE', ['OWNER', 'SUPERADMIN']),
      admin(SUPER_ID, 'super@plasurf.test', 'ACTIVE', ['SUPERADMIN']),
      admin(INVITED_ID, 'invited@plasurf.test', 'INVITED', ['SUPERADMIN']),
    ],
    // 역할 이력: 최초 OWNER는 초기 설정(부여자 없음), super@는 해제 후 재부여된 이력이 있다.
    roleAssignments: [
      assignment(1, OWNER_ID, 'OWNER', null, '2026-11-01T00:00:00.000Z'),
      assignment(2, OWNER_ID, 'SUPERADMIN', null, '2026-11-01T00:00:00.000Z'),
      assignment(3, SUPER_ID, 'SUPERADMIN', OWNER_ID, '2026-11-01T01:00:00.000Z', OWNER_ID, '2026-11-10T05:00:00.000Z'),
      assignment(4, SUPER_ID, 'SUPERADMIN', OWNER_ID, '2026-11-12T02:00:00.000Z'),
      assignment(5, INVITED_ID, 'SUPERADMIN', SUPER_ID, new Date(now).toISOString()),
    ],
    sessions: [],
    currentSessionId: null,
    throttles: {},
    resetRequestLog: { source: [], byEmail: {} },
    tokens: [],
    outbox: [],
    emailDeliveryOutcome: 'accepted' as const,
  };
  // super@가 1시간 전에 invited@를 초대했고 메일 접수가 확인돼 링크가 활성화된 상태로 시작한다.
  // super@의 역할을 빼면 이 링크가 폐기된다.
  issueToken(seeded as unknown as MockState, now - 60 * 60 * 1000, INVITED_ID, 'INVITATION', SUPER_ID);
  settleInvitations(seeded as unknown as MockState, now);
  return seeded;
}

function currentSession(store: MockStore): { session: MockSessionRecord; admin: MockAdminRecord } | null {
  const state = store.getState();
  const session = state.sessions.find((s) => s.id === state.currentSessionId);
  const now = store.now();
  if (!session || session.revokedAt || Date.parse(session.expiresAt) <= now) return null;
  if (session.idleExpiresAt && Date.parse(session.idleExpiresAt) <= now) return null;
  const admin = state.admins.find((a) => a.id === session.adminId);
  if (!admin || admin.status !== 'ACTIVE') return null;
  return { session, admin };
}

const sessionRequired = () => new ApiError(401, 'SESSION_UNAVAILABLE', '로그인이 필요합니다.');

/** 세션 확인을 통과한 요청마다 유휴 만료를 연장한다(절대 만료는 넘지 않음). */
function touchSession(store: MockStore, sessionId: string) {
  store.update((draft) => {
    const session = draft.sessions.find((s) => s.id === sessionId);
    if (!session) return;
    const idle = Math.min(store.now() + SESSION_IDLE_MS, Date.parse(session.expiresAt));
    session.idleExpiresAt = new Date(idle).toISOString();
  });
}

/** 유효한 세션을 확인하고 유휴 만료를 연장한다. 없으면 401 SESSION_UNAVAILABLE */
function requireSession(store: MockStore) {
  const current = currentSession(store);
  if (!current) throw sessionRequired();
  touchSession(store, current.session.id);
  return currentSession(store)!;
}

/** 관리자 세션과 요청 시점 역할을 확인한다. 다른 mock API가 사용한다. */
export function requirePermission(store: MockStore, permission: Permission): MockAdminRecord {
  const current = requireSession(store);
  if (!hasPermission(current.admin.roleCodes, permission)) {
    throw new ApiError(403, 'FORBIDDEN', '이 작업을 할 권한이 없습니다.');
  }
  return current.admin;
}

export function createAuthApi(store: MockStore) {
  const { now, iso } = store;

  /** expiresAt은 유휴 만료와 절대 만료 중 먼저 오는 시각 */
  function toView(session: MockSessionRecord, admin: MockAdminRecord): AdminSession {
    const idle = session.idleExpiresAt ?? session.expiresAt;
    return {
      admin: { id: admin.id, email: admin.email, roleCodes: [...admin.roleCodes] },
      expiresAt: idle < session.expiresAt ? idle : session.expiresAt,
    };
  }

  const linkInvalid = () => new ApiError(404, 'LINK_INVALID', '링크가 만료되었거나 이미 사용되었습니다.');

  function assertNewPassword(password: string) {
    const violation =
      checkPasswordLength(password) ?? (MOCK_COMMON_PASSWORDS.includes(password.normalize('NFC')) ? 'BLOCKED' : null);
    if (violation) {
      throw new ApiError(400, 'PASSWORD_INVALID', '사용할 수 없는 비밀번호입니다.', {
        fieldErrors: [{ field: 'password', code: violation }],
      });
    }
  }

  /**
   * 링크를 쓸 수 있는지 한곳에서 판단한다: 용도·만료·사용·폐기, 대상 계정 상태,
   * 초대라면 발급자의 현재 초대 권한. 사전 확인과 실제 제출이 같은 기준을 쓴다.
   */
  function usableLink(
    raw: string,
    purpose: MockTokenPurpose,
  ): { token: MockTokenRecord; admin: MockAdminRecord } | null {
    const state = store.getState();
    const token = state.tokens.find((t) => t.token === raw && t.purpose === purpose);
    // 초대 링크는 발송 접수가 확인돼 활성화된 뒤에만 쓸 수 있다.
    if (!token || !isUnused(token) || !token.activatedAt || !token.expiresAt) return null;
    if (Date.parse(token.expiresAt) <= now()) return null;
    const admin = state.admins.find((a) => a.id === token.adminId);
    if (!admin || admin.status !== (purpose === 'INVITATION' ? 'INVITED' : 'ACTIVE')) return null;
    if (purpose === 'INVITATION' && token.issuedByAdminId) {
      const issuer = state.admins.find((a) => a.id === token.issuedByAdminId);
      if (!issuer || !hasPermission(issuer.roleCodes, 'admins:manage')) return null;
    }
    return { token, admin };
  }

  const api = {
    async login(input: { email: string; password: string }): Promise<AdminSession> {
      await store.respond();
      const state = store.getState();
      const email = input.email.trim().toLowerCase();
      const at = now();
      const accountKey = accountThrottleKey(email);
      const keys = [accountKey, SOURCE_THROTTLE_KEY];
      // 차단 시각은 비밀번호 검증 전에 확인한다. 두 제한이 모두 풀릴 때까지 남은 시간을 올림해 알린다.
      const blockedUntil = Math.max(0, ...keys.map((key) => liveThrottle(state.throttles[key], at)?.blockedUntil ?? 0));
      if (blockedUntil > at) {
        throw new ApiError(429, 'LOGIN_RATE_LIMITED', '잠시 후 다시 시도해 주세요.', {
          retryAfterSeconds: Math.ceil((blockedUntil - at) / 1000),
        });
      }

      const admin = state.admins.find((a) => a.email === email);
      // 비밀번호는 앞뒤 공백을 보존하고 NFC로 비교한다.
      const passwordMatches = admin?.password.normalize('NFC') === input.password.normalize('NFC');
      // 없는 계정·초대 중 계정·비밀번호 불일치를 같은 응답으로 처리한다.
      // 차단 기준에 닿은 실패도 401이고, 다음 요청부터 429다.
      if (!admin || admin.status !== 'ACTIVE' || !passwordMatches) {
        store.update((draft) => {
          pruneThrottles(draft, at);
          draft.throttles[accountKey] = recordLoginFailure(
            liveThrottle(draft.throttles[accountKey], at),
            LOGIN_THROTTLE_RULES.account,
            at,
          );
          draft.throttles[SOURCE_THROTTLE_KEY] = recordLoginFailure(
            liveThrottle(draft.throttles[SOURCE_THROTTLE_KEY], at),
            LOGIN_THROTTLE_RULES.source,
            at,
          );
        });
        throw new ApiError(401, 'INVALID_CREDENTIALS', '이메일 또는 비밀번호가 올바르지 않습니다.');
      }

      const session: MockSessionRecord = {
        id: crypto.randomUUID(),
        adminId: admin.id,
        expiresAt: iso(now() + SESSION_ABSOLUTE_MS),
        idleExpiresAt: iso(now() + SESSION_IDLE_MS),
        revokedAt: null,
      };
      store.update((draft) => {
        // 성공하면 이메일 집계만 초기화하고 접속 출처 집계는 유지한다.
        delete draft.throttles[accountKey];
        // 이 브라우저의 이전 세션(다른 계정 포함)은 새 로그인으로 대체되므로 폐기한다.
        const previous = draft.sessions.find((s) => s.id === draft.currentSessionId && !s.revokedAt);
        if (previous) previous.revokedAt = iso();
        draft.sessions.push(session);
        draft.currentSessionId = session.id;
      });
      return toView(session, admin);
    },

    async logout(): Promise<void> {
      await store.respond();
      const current = currentSession(store);
      if (!current) throw sessionRequired();
      store.update((draft) => {
        const session = draft.sessions.find((s) => s.id === current.session.id);
        if (session) session.revokedAt = iso();
        draft.currentSessionId = null;
      });
    },

    async getMe(): Promise<AdminSession> {
      await store.respond();
      const current = requireSession(store);
      return toView(current.session, current.admin);
    },

    /**
     * 재설정 요청 한도(직전 60분). 접속 출처당 10회를 넘으면 429와 Retry-After를 반환한다.
     * 대상 이메일당 3회를 넘으면 202로 접수하고 발송을 생략한다.
     */
    async requestPasswordReset(input: { email: string }): Promise<void> {
      await store.respond();
      const email = normalizeEmail(input.email);
      if (!EMAIL_PATTERN.test(email)) throw new ApiError(400, 'VALIDATION_FAILED', '이메일 형식을 확인해 주세요.');
      const requestedAt = now();
      const windowStart = requestedAt - RESET_WINDOW_MS;
      const log = store.getState().resetRequestLog;
      const sourceRecent = log.source.filter((t) => t > windowStart);
      if (sourceRecent.length >= RESET_SOURCE_LIMIT) {
        const retryAt = Math.min(...sourceRecent) + RESET_WINDOW_MS;
        throw new ApiError(429, 'PASSWORD_RESET_RATE_LIMITED', '잠시 후 다시 요청해 주세요.', {
          retryAfterSeconds: Math.ceil((retryAt - requestedAt) / 1000),
        });
      }
      const emailRecent = (log.byEmail[email] ?? []).filter((t) => t > windowStart);
      const withinEmailLimit = emailRecent.length < RESET_EMAIL_LIMIT;
      const admin = store.getState().admins.find((a) => a.email === email);
      store.update((draft) => {
        // 접속 출처 한도를 통과한 요청은 대상 이메일 한도를 넘어도 출처 집계에 포함한다.
        draft.resetRequestLog.source = [...sourceRecent, requestedAt];
        if (withinEmailLimit) draft.resetRequestLog.byEmail[email] = [...emailRecent, requestedAt];
        // 활성 계정에만 링크를 보낸다.
        if (withinEmailLimit && admin?.status === 'ACTIVE') {
          issueToken(draft, requestedAt, admin.id, 'PASSWORD_RESET', null);
        }
      });
    },

    /**
     * POST /auth/link-validations: 비밀번호 입력 화면을 열 때 링크를 미리 확인한다(소비하지 않음).
     * 쓸 수 없으면 404 LINK_INVALID. 초대 링크에만 초대받은 이메일을 준다.
     */
    async validateLink(input: { token: string; purpose: 'invitation' | 'passwordReset' }) {
      await store.respond();
      const link = usableLink(input.token, input.purpose === 'invitation' ? 'INVITATION' : 'PASSWORD_RESET');
      if (!link) throw linkInvalid();
      return input.purpose === 'invitation'
        ? { expiresAt: link.token.expiresAt!, email: link.admin.email }
        : { expiresAt: link.token.expiresAt! };
    },

    async resetPassword(input: { token: string; password: string }): Promise<void> {
      await store.respond();
      const link = usableLink(input.token, 'PASSWORD_RESET');
      if (!link) throw linkInvalid();
      const { token, admin } = link;
      assertNewPassword(input.password);
      // 비밀번호 갱신·링크 소비·기존 세션 폐기를 함께 처리한다.
      store.update((draft) => {
        draft.admins.find((a) => a.id === admin.id)!.password = input.password;
        draft.tokens.find((t) => t.id === token.id)!.consumedAt = iso();
        for (const session of draft.sessions) {
          if (session.adminId === admin.id && !session.revokedAt) session.revokedAt = iso();
        }
      });
    },

    async acceptInvitation(input: { token: string; password: string }): Promise<void> {
      await store.respond();
      // 수락 시점에도 발급자의 초대 권한을 확인한다(usableLink).
      const link = usableLink(input.token, 'INVITATION');
      if (!link) throw linkInvalid();
      const { token, admin } = link;
      assertNewPassword(input.password);
      store.update((draft) => {
        const target = draft.admins.find((a) => a.id === admin.id)!;
        target.password = input.password;
        target.status = 'ACTIVE';
        target.activatedAt = iso();
        draft.tokens.find((t) => t.id === token.id)!.consumedAt = iso();
        // 다른 미사용 초대 링크(접수 대기 중인 시도 포함)는 함께 폐기한다.
        for (const other of draft.tokens) {
          if (other.adminId === admin.id && other.purpose === 'INVITATION' && isUnused(other)) {
            other.revokedAt = iso();
          }
        }
      });
    },
  };

  const dev = {
    /**
     * OWNER 부여·해제는 일반 관리 기능에서 제공하지 않으므로 여기서도 막는다.
     * 초대 권한을 잃으면 그 관리자가 보낸 미사용 초대 링크를 폐기한다.
     */
    setRole(adminId: string, role: Exclude<RoleCode, 'OWNER'>, enabled: boolean) {
      store.update((draft) => {
        const admin = draft.admins.find((a) => a.id === adminId);
        if (!admin) return;
        const others = admin.roleCodes.filter((r) => r !== role);
        // 개발 패널의 변경은 부여·해제자를 비워 둔다(시스템).
        applyRoleChange(draft, now(), adminId, enabled ? [...others, role] : others, null);
      });
    },
    /** OWNER 이름으로 초대 링크를 재발급한다. 메일함·링크 시나리오를 빠르게 만들 때 쓴다. */
    reissueInvitation(adminId: string) {
      store.update((draft) => {
        const owner = draft.admins.find((a) => a.roleCodes.includes('OWNER'));
        const target = draft.admins.find((a) => a.id === adminId);
        if (owner && target?.status === 'INVITED') issueToken(draft, now(), adminId, 'INVITATION', owner.id);
      });
    },
    expireToken(tokenId: string) {
      store.update((draft) => {
        const token = draft.tokens.find((t) => t.id === tokenId);
        if (token) token.expiresAt = iso(now() - 1000);
      });
    },
    expireCurrentSession() {
      store.update((draft) => {
        const session = draft.sessions.find((s) => s.id === draft.currentSessionId);
        if (session) {
          session.expiresAt = iso(now() - 1000);
          session.idleExpiresAt = iso(now() - 1000);
        }
      });
    },
    resetThrottles() {
      store.update((draft) => {
        draft.throttles = {};
        draft.resetRequestLog = { source: [], byEmail: {} };
      });
    },
  };

  return { api, dev };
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
