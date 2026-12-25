import { hasPermission, type Permission } from '../../domain/permissions';
import { ApiError } from '../errors';
import type { MockAdminRecord, MockSessionRecord, MockStore } from './store';

/** 관리자 세션: 마지막 유효한 요청부터 30분(유휴), 로그인부터 최대 8시간(절대). design/api/admin.md */
export const SESSION_IDLE_MS = 30 * 60 * 1000;
export const SESSION_ABSOLUTE_MS = 8 * 60 * 60 * 1000;

export function currentSession(store: MockStore): { session: MockSessionRecord; admin: MockAdminRecord } | null {
  const state = store.getState();
  const session = state.sessions.find((s) => s.id === state.currentSessionId);
  const now = store.now();
  if (!session || session.revokedAt || Date.parse(session.expiresAt) <= now) return null;
  if (session.idleExpiresAt && Date.parse(session.idleExpiresAt) <= now) return null;
  const admin = state.admins.find((a) => a.id === session.adminId);
  if (!admin || admin.status !== 'ACTIVE') return null;
  return { session, admin };
}

export const sessionRequired = () => new ApiError(401, 'SESSION_UNAVAILABLE', '로그인이 필요합니다.');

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
export function requireSession(store: MockStore) {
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
