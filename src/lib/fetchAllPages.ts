import type { Page, PageParams } from '../clients/ports';

/** 커서를 따라 모든 페이지를 이어 받는다. 개수가 적은 목록에만 쓴다. */
export async function fetchAllPages<T>(fetchPage: (params: PageParams) => Promise<Page<T>>, limit = 100): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const page: Page<T> = await fetchPage({ cursor, limit });
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}
