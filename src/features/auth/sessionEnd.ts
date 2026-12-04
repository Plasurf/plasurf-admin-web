/**
 * 세션이 왜 끝났는지 기억해 로그인 화면 안내를 고른다.
 * - logout: 사용자가 직접 로그아웃 → 안내 없음, 이전 경로 기억 안 함
 * - expired: 사용 중 세션을 잃음 → "세션이 만료되었습니다" + 원래 경로로 복귀
 */
export type SessionEndReason = 'logout' | 'expired';

let reason: SessionEndReason | null = null;

export function markSessionEnded(next: SessionEndReason) {
  reason = next;
}

export function peekSessionEnd(): SessionEndReason | null {
  return reason;
}

export function clearSessionEnd() {
  reason = null;
}
