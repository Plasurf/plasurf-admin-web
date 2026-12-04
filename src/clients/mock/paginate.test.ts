import { describe, expect, it } from 'vitest';
import { ApiError } from '../errors';
import { paginate } from './paginate';

const items = Array.from({ length: 5 }, (_, i) => i);
const errorOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error as ApiError;
  }
  throw new Error('실패해야 합니다');
};

describe('mock 커서 페이지 (공통 페이지 계약)', () => {
  it('limit는 1~100의 정수만 받는다', () => {
    for (const limit of [0, 101, 1.5]) {
      expect(errorOf(() => paginate(items, { limit })).code).toBe('VALIDATION_FAILED');
    }
    expect(paginate(items, { limit: 100 }).items).toHaveLength(5);
  });

  it('형식이 잘못됐거나 범위를 벗어난 커서는 400 INVALID_CURSOR', () => {
    for (const cursor of ['abc', '0', '99']) {
      const error = errorOf(() => paginate(items, { cursor }));
      expect([error.status, error.code]).toEqual([400, 'INVALID_CURSOR']);
    }
  });

  it('받은 nextCursor로 이어 읽는다', () => {
    const first = paginate(items, { limit: 2 });
    expect(paginate(items, { limit: 2, cursor: first.nextCursor }).items).toEqual([2, 3]);
  });
});
