import type { AdminSession, RoleCode } from '../../domain/admin';
import { EMAIL_PATTERN, normalizeEmail } from '../../domain/adminAccounts';
import { checkPasswordLength } from '../../domain/password';
import { hasPermission } from '../../domain/permissions';
import { ApiError } from '../errors';
import { applyRoleChange } from './adminRoles';
import { SESSION_ABSOLUTE_MS, SESSION_IDLE_MS, currentSession, requireSession, sessionRequired } from './authSession';
import { issueToken, isUnused, revokeUnusedTokens } from './authTokens';
import {
  LOGIN_THROTTLE_RULES,
  SOURCE_THROTTLE_KEY,
  accountThrottleKey,
  liveThrottle,
  pruneThrottles,
  recordLoginFailure,
} from './loginThrottle';
import type { MockAdminRecord, MockSessionRecord, MockStore, MockTokenPurpose, MockTokenRecord } from './store';

/** 서버의 흔한·유출 비밀번호 목록을 흉내 낸다. */
export const MOCK_COMMON_PASSWORDS = ['123456789012345', 'password1234567', 'qwertyuiopasdfg', 'aaaaaaaaaaaaaaa'];

/** 재설정 요청 한도. design/authentication.md#비밀번호-재설정-요청-한도 */
const RESET_WINDOW_MS = 60 * 60 * 1000;
const RESET_SOURCE_LIMIT = 10;
const RESET_EMAIL_LIMIT = 3;

/** 인증 API(로그인·로그아웃·내 정보·비밀번호 재설정·초대 수락)와 개발 패널용 조작 */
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
      const email = normalizeEmail(input.email);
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
      // 비밀번호 갱신·링크 소비·기존 세션 폐기·이메일 단위 로그인 실패 집계 초기화를 함께 처리한다.
      // 접속 출처 집계와 재설정 요청 한도는 유지한다(design/authentication.md#관리자-비밀번호-재설정).
      store.update((draft) => {
        draft.admins.find((a) => a.id === admin.id)!.password = input.password;
        delete draft.throttles[accountThrottleKey(admin.email)];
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
        revokeUnusedTokens(draft, now(), (t) => t.adminId === admin.id && t.purpose === 'INVITATION');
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
