/**
 * 신고·조치 보관 기한. policies/product-policy.md#자료별-보관-기한, design/data-model.md(retain_until)
 * - 신고: 접수 후 90일. 조치의 근거로 연결되면 그 조치의 보관 기한도 적용(더 늦은 쪽)
 * - 노출 제한: 적용 중에는 계속 보관, 종료(해제·대상 영구 삭제) 후 90일. 해제 기록은 해제한 제한과 같은 기한
 * - 증빙(스냅샷): 연결된 보존 신고의 기한 중 가장 늦은 시점. 적용 중인 제한의 근거면 제한이 끝날 때까지
 * retainUntil이 null이면 "적용 중인 제한의 근거라 아직 기한이 정해지지 않음"을 뜻한다.
 */
export const RETENTION_DAYS = 90;
/** 이 기간 안에 파기되면 임박으로 표시한다. */
export const PURGE_WARNING_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
/** 한국 시간 기준 날짜 번호. 화면의 파기 날짜(formatDate)와 같은 달력으로 일수를 센다. */
const kstDay = (ms: number) => Math.floor((ms + KST_OFFSET_MS) / DAY_MS);

export type RetentionState =
  { kind: 'held' } | { kind: 'scheduled' | 'soon'; daysLeft: number; at: string } | { kind: 'expired'; at: string };

/**
 * daysLeft는 오늘(한국 날짜)부터 파기 날짜까지의 날 수다. 0이면 오늘 파기(D-day)된다.
 * 시각이 이미 지났으면 expired.
 */
export function retentionState(retainUntil: string | null, now: number = Date.now()): RetentionState {
  if (retainUntil === null) return { kind: 'held' };
  const at = Date.parse(retainUntil);
  if (at <= now) return { kind: 'expired', at: retainUntil };
  const daysLeft = kstDay(at) - kstDay(now);
  return { kind: daysLeft <= PURGE_WARNING_DAYS ? 'soon' : 'scheduled', daysLeft, at: retainUntil };
}

/** D-n 표기. 오늘 파기되면 D-day */
export function formatDaysLeft(daysLeft: number): string {
  return daysLeft === 0 ? 'D-day' : `D-${daysLeft}`;
}

/** 여러 기한 중 가장 늦은 것. 하나라도 null(적용 중인 제한의 근거)이면 null. 빈 목록은 넘기지 않는다. */
export function latestRetention(values: (string | null)[]): string | null {
  if (values.some((v) => v === null)) return null;
  // 서버 시각은 소수 자릿수가 일정하지 않아 문자열이 아니라 시각으로 비교한다.
  return values.reduce<string | null>((max, v) => (max === null || Date.parse(v!) > Date.parse(max) ? v : max), null);
}
