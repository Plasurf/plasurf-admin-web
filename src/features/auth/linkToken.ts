/**
 * 관리자 이메일 링크의 토큰 위치 (design/authentication.md#관리자-이메일-링크)
 * - 확정 형식은 프래그먼트 `#token=<token>`이다. 프래그먼트는 서버 요청과 Referer에 실리지 않는다.
 * - 이미 발급한 쿼리 형식 `?token=<token>` 링크는 만료 시각까지 함께 읽는다.
 */

interface LinkLocation {
  search: string;
  hash: string;
}

/** 프래그먼트를 먼저 읽고, 없으면 쿼리를 읽는다. 빈 값은 토큰 없음으로 본다. */
export function readLinkToken(location: LinkLocation): string | null {
  const fromHash = new URLSearchParams(location.hash.replace(/^#/, '')).get('token');
  if (fromHash) return fromHash;
  return new URLSearchParams(location.search).get('token') || null;
}

/** 주소에 남길 search·hash. 토큰만 지우고 다른 값은 유지한다. */
export function stripLinkToken(location: LinkLocation): LinkLocation {
  const search = new URLSearchParams(location.search);
  search.delete('token');
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  hash.delete('token');
  const searchText = search.toString();
  const hashText = hash.toString();
  return { search: searchText ? `?${searchText}` : '', hash: hashText ? `#${hashText}` : '' };
}

/** 주소에 토큰이 들어 있는지(프래그먼트나 쿼리의 token 키가 있으면 빈 값이어도 지운다) */
export function hasLinkToken(location: LinkLocation): boolean {
  return (
    new URLSearchParams(location.hash.replace(/^#/, '')).has('token') ||
    new URLSearchParams(location.search).has('token')
  );
}
