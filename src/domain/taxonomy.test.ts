import { describe, expect, it } from 'vitest';
import { taxonomyDescriptionProblem, taxonomyNameProblem } from './taxonomy';

describe('분류 이름·설명 규칙', () => {
  it('이름: 저장할 수 없는 문자 → 빈 값 → 50자 순으로 본다', () => {
    expect(taxonomyNameProblem('심야\u0000')).toBe('INVALID_FORMAT');
    expect(taxonomyNameProblem('   ')).toBe('REQUIRED');
    expect(taxonomyNameProblem('ㄱ'.repeat(51))).toBe('TOO_LONG');
    expect(taxonomyNameProblem(`  ${'ㄱ'.repeat(50)}  `)).toBeNull();
  });

  it('설명: 선택 입력이고, 앞뒤 공백은 길이에 넣지 않는다', () => {
    expect(taxonomyDescriptionProblem(null)).toBeNull();
    expect(taxonomyDescriptionProblem('   ')).toBeNull();
    expect(taxonomyDescriptionProblem(`${'ㄱ'.repeat(500)}   `)).toBeNull();
    expect(taxonomyDescriptionProblem('ㄱ'.repeat(501))).toBe('TOO_LONG');
    expect(taxonomyDescriptionProblem('설명\u0000')).toBe('INVALID_CHARACTER');
  });
});
