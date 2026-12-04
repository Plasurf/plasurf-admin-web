/**
 * 공통 입력 기준. policies/product-policy.md#공통-입력-기준
 * 앞뒤 공백(탭·줄바꿈 포함) 제거 → NFC 정규화 → 코드 포인트 수 검사.
 * 문자열 length나 HTML maxLength를 글자 수로 쓰지 않는다.
 */
export function normalizeText(value: string, { trim = true }: { trim?: boolean } = {}): string {
  return (trim ? value.trim() : value).normalize('NFC');
}

/** 처리한 값의 코드 포인트 수 */
export function textLength(value: string, options?: { trim?: boolean }): number {
  return Array.from(normalizeText(value, options)).length;
}

/** 처리 후 비어 있으면 미입력(null)으로 본다. */
export function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const normalized = normalizeText(value);
  return normalized === '' ? null : normalized;
}
