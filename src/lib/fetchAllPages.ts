import { isApiError } from '../clients/errors';
import type { Page, PageParams } from '../clients/ports';

/**
 * 커서를 따라 모든 페이지를 이어 받는다. 개수가 적은 목록에만 쓴다.
 * 중간에 커서가 무효가 되면(400 INVALID_CURSOR) 공통 계약대로 첫 페이지부터 한 번 다시 읽는다.
 */
export async function fetchAllPages<T>(fetchPage: (params: PageParams) => Promise<Page<T>>, limit = 100): Promise<T[]> {
  for (let attempt = 0; ; attempt++) {
    const items: T[] = [];
    let cursor: string | null = null;
    try {
      do {
        const page: Page<T> = await fetchPage({ cursor, limit });
        items.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor);
      return items;
    } catch (error) {
      if (attempt === 0 && cursor && isApiError(error) && error.code === 'INVALID_CURSOR') continue;
      throw error;
    }
  }
}
