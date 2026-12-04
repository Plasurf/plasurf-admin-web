import type { Page, PageParams } from '../ports/common';

/** 정렬이 끝난 목록을 커서 페이지로 자른다. mock의 커서는 오프셋 문자열이다. */
export function paginate<T>(items: T[], params: PageParams = {}, defaultLimit = 20): Page<T> {
  const limit = Math.min(Math.max(params.limit ?? defaultLimit, 1), 100);
  const offset = Number(params.cursor ?? 0) || 0;
  const slice = items.slice(offset, offset + limit);
  return { items: slice, nextCursor: offset + limit < items.length ? String(offset + limit) : null };
}
