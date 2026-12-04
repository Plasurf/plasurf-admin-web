import { describe, expect, it } from 'vitest';
import { ApiError } from '../clients/errors';
import { fetchAllPages } from './fetchAllPages';

describe('fetchAllPages', () => {
  it('중간 커서가 무효가 되면 첫 페이지부터 한 번 다시 읽는다', async () => {
    let calls = 0;
    const items = await fetchAllPages<number>(async ({ cursor }) => {
      calls += 1;
      if (calls === 2) throw new ApiError(400, 'INVALID_CURSOR', '');
      return cursor ? { items: [2], nextCursor: null } : { items: [1], nextCursor: 'next' };
    });
    expect(items).toEqual([1, 2]);
    expect(calls).toBe(4);
  });

  it('다시 읽어도 무효면 오류를 그대로 던진다', async () => {
    const fetchPage = async ({ cursor }: { cursor?: string | null }) => {
      if (cursor) throw new ApiError(400, 'INVALID_CURSOR', '');
      return { items: [1], nextCursor: 'next' };
    };
    await expect(fetchAllPages(fetchPage)).rejects.toMatchObject({ code: 'INVALID_CURSOR' });
  });
});
