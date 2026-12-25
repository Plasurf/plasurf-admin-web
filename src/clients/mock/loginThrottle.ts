import type { MockLoginThrottle, MockState } from './store';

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
export function liveThrottle(row: MockLoginThrottle | undefined, at: number): MockLoginThrottle | undefined {
  return row && row.expiresAt > at ? row : undefined;
}

/** 실패 한 번을 집계한다. 기준에 닿으면 차단하고 failureCount를 0으로 돌린다. */
export function recordLoginFailure(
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

/** 만료된 집계 행을 지운다. */
export function pruneThrottles(draft: MockState, at: number) {
  for (const [key, row] of Object.entries(draft.throttles)) if (row.expiresAt <= at) delete draft.throttles[key];
}
