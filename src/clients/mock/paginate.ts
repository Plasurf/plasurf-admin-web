import { ApiError } from '../errors';
import type { Page, PageParams } from '../ports/common';

/**
 * 정렬이 끝난 목록을 커서 페이지로 자른다. mock의 커서는 오프셋 문자열이다.
 * 공통 페이지 계약(design/api/README.md#페이지-조회):
 * - limit는 1~100의 정수. 벗어나면 400 VALIDATION_FAILED
 * - 형식이 잘못됐거나 쓸 수 없는 커서는 400 INVALID_CURSOR (웹은 첫 페이지부터 다시 읽는다)
 */
export function paginate<T>(items: T[], params: PageParams = {}, defaultLimit = 20): Page<T> {
  const limit = params.limit ?? defaultLimit;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ApiError(400, 'VALIDATION_FAILED', '요청 값을 확인해 주세요.', {
      fieldErrors: [{ field: 'limit', code: 'OUT_OF_RANGE' }],
    });
  }
  let offset = 0;
  if (params.cursor != null) {
    offset = /^\d+$/.test(params.cursor) ? Number(params.cursor) : -1;
    if (offset < 1 || offset > items.length) {
      throw new ApiError(400, 'INVALID_CURSOR', '목록 위치가 바뀌었습니다. 처음부터 다시 불러옵니다.');
    }
  }
  const slice = items.slice(offset, offset + limit);
  return { items: slice, nextCursor: offset + limit < items.length ? String(offset + limit) : null };
}
