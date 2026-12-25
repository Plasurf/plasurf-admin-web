import { describe, expect, it } from 'vitest';
import { hasUnstorableChar, normalizeAddress } from './text';

describe('저장할 수 없는 문자', () => {
  it('널 문자와 짝 없는 서로게이트를 찾는다', () => {
    expect(hasUnstorableChar('카페\u0000')).toBe(true);
    expect(hasUnstorableChar('앞\uD83D')).toBe(true); // 상위 서로게이트만
    expect(hasUnstorableChar('\uDE00뒤')).toBe(true); // 하위 서로게이트만
    expect(hasUnstorableChar('\uDE00\uD83D')).toBe(true); // 순서가 뒤바뀐 쌍
  });

  it('이모지 같은 보충 평면 문자와 일반 텍스트, 빈 값은 허용한다', () => {
    expect(hasUnstorableChar('맛집 😀 🍜')).toBe(false);
    expect(hasUnstorableChar('줄바꿈\n탭\t')).toBe(false);
    expect(hasUnstorableChar('')).toBe(false);
    expect(hasUnstorableChar(null)).toBe(false);
    expect(hasUnstorableChar(undefined)).toBe(false);
  });
});

describe('normalizeAddress', () => {
  it('NFC·앞뒤 공백 제거 후 내부 연속 공백 문자를 한 칸으로 줄인다', () => {
    expect(normalizeAddress(' 서울　성동구\t\n서울숲2길  18 ')).toBe('서울 성동구 서울숲2길 18');
    expect(normalizeAddress('   ')).toBeNull();
    expect(normalizeAddress(null)).toBeNull();
  });
});
