import { describe, expect, it } from 'vitest';
import { formatDaysLeft, latestRetention, retentionState } from './retention';

// 2026-12-24 10:00 KST
const NOW = Date.parse('2026-12-24T01:00:00Z');

describe('보관 기한 D-n', () => {
  it('한국 날짜로 센다: 같은 날 늦은 시각은 D-day, 다음 날 새벽은 D-1', () => {
    expect(retentionState('2026-12-24T14:00:00Z', NOW)).toMatchObject({ kind: 'soon', daysLeft: 0 }); // 23:00 KST
    expect(retentionState('2026-12-24T15:30:00Z', NOW)).toMatchObject({ kind: 'soon', daysLeft: 1 }); // 다음 날 00:30 KST
    // 임박 표시는 14일까지
    expect(retentionState('2027-01-07T01:00:00Z', NOW)).toMatchObject({ kind: 'soon', daysLeft: 14 });
    expect(retentionState('2027-01-08T01:00:00Z', NOW)).toMatchObject({ kind: 'scheduled', daysLeft: 15 });
  });

  it('시각이 지났으면 expired, null이면 계속 보관', () => {
    expect(retentionState('2026-12-24T00:59:59Z', NOW).kind).toBe('expired');
    expect(retentionState(null, NOW).kind).toBe('held');
  });

  it('표기와 가장 늦은 기한', () => {
    expect(formatDaysLeft(0)).toBe('D-day');
    expect(formatDaysLeft(3)).toBe('D-3');
    expect(latestRetention(['2027-01-01T00:00:00Z', '2027-02-01T00:00:00Z'])).toBe('2027-02-01T00:00:00Z');
    expect(latestRetention(['2027-01-01T00:00:00Z', null])).toBeNull();
    // 소수 자릿수가 달라도 시각으로 비교한다(문자열로는 '.123Z' < 'Z'라 순서가 뒤집힌다).
    expect(latestRetention(['2027-01-01T00:00:00Z', '2027-01-01T00:00:00.123456Z'])).toBe(
      '2027-01-01T00:00:00.123456Z',
    );
  });
});
