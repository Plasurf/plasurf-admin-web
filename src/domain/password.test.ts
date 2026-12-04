import { describe, expect, it } from 'vitest';
import { checkPasswordLength, codePointLength, hasSurroundingWhitespace } from './password';

describe('비밀번호 길이 기준', () => {
  it('NFC 정규화 후 코드 포인트로 센다', () => {
    // 'ㅎ'+'ㅏ'+'ㄴ' 조합형(NFD) 3개 코드 포인트 → NFC '한' 1개
    const decomposed = '\u1112\u1161\u11ab';
    expect(Array.from(decomposed)).toHaveLength(3);
    expect(codePointLength(decomposed)).toBe(1);
    // 이모지는 UTF-16 length 2지만 코드 포인트 1개
    expect('😀'.length).toBe(2);
    expect(codePointLength('😀')).toBe(1);
  });

  it('15~128자를 허용한다', () => {
    expect(checkPasswordLength('a'.repeat(14))).toBe('PASSWORD_TOO_SHORT');
    expect(checkPasswordLength('a'.repeat(15))).toBeNull();
    expect(checkPasswordLength('a'.repeat(128))).toBeNull();
    expect(checkPasswordLength('a'.repeat(129))).toBe('PASSWORD_TOO_LONG');
  });

  it('이모지 15개는 UTF-16 length가 30이어도 15자다', () => {
    expect(checkPasswordLength('😀'.repeat(14))).toBe('PASSWORD_TOO_SHORT');
    expect(checkPasswordLength('😀'.repeat(15))).toBeNull();
  });

  it('앞뒤 공백도 길이에 포함한다', () => {
    expect(checkPasswordLength(` ${'a'.repeat(13)} `)).toBeNull();
    expect(hasSurroundingWhitespace(' abc')).toBe(true);
    expect(hasSurroundingWhitespace('a b c')).toBe(false);
  });
});
