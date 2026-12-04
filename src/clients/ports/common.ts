/** 커서 페이지. design/api/README.md#공통-형식 */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface PageParams {
  cursor?: string | null;
  limit?: number;
}
