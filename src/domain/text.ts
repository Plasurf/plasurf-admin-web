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

/**
 * 도로명·지번 주소 정규화 (policies/product-policy.md#주소-정규화, plasurf-docs #112)
 * NFC → 앞뒤 공백 제거 → 내부 공백 구간을 일반 공백(U+0020) 한 칸으로. 비면 null.
 * 공백은 유니코드 White_Space 속성으로 판정한다(U+00A0·U+0085 포함, U+FEFF 제외). JS의 \s·trim()과 다르다.
 */
export function normalizeAddress(value: string | null | undefined): string | null {
  if (value == null) return null;
  const normalized = value
    .normalize('NFC')
    .replace(/^\p{White_Space}+|\p{White_Space}+$/gu, '')
    .replace(/\p{White_Space}+/gu, ' ');
  return normalized === '' ? null : normalized;
}

/**
 * UTF-8로 저장할 수 없는 문자: 널 문자(U+0000)와 짝 없는 서로게이트.
 * 이모지 같은 보충 평면 문자(짝이 맞는 서로게이트)는 허용한다. 값을 고치거나 지우지 않고 입력 오류로 처리한다.
 */
const UNSTORABLE_CHAR = /\u0000|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

export function hasUnstorableChar(value: string | null | undefined): boolean {
  return value != null && UNSTORABLE_CHAR.test(value);
}

/** 저장할 수 없는 문자의 필드 오류 코드 (확정, design/api/admin.md: 장소 텍스트·새 사진 출처·분류 이름·설명·조치 판단 근거) */
export const UNSTORABLE_CHAR_CODE = 'INVALID_FORMAT';

export const UNSTORABLE_CHAR_MESSAGE = '저장할 수 없는 문자(널 문자 등)가 들어 있습니다. 해당 문자를 지워 주세요.';
