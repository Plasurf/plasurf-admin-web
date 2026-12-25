import { TAXONOMY_DESCRIPTION_MAX_LENGTH } from '../../domain/taxonomy';
import { INVALID_CHARACTER, INVALID_CHARACTER_MESSAGE } from '../../domain/text';

/** 분류 입력 오류 문구 */
export function taxonomyErrorMessage(field: string, code: string): string {
  if (field === 'code' && code === 'DUPLICATE') return '이미 사용 중인 코드입니다.';
  // code의 INVALID_FORMAT
  if (field === 'code') return '영문 소문자로 시작하고 소문자·숫자·밑줄(_)로 2~32자를 입력해 주세요.';
  if (code === INVALID_CHARACTER) return INVALID_CHARACTER_MESSAGE;
  if (field === 'description' && code === 'TOO_LONG')
    return `설명은 ${TAXONOMY_DESCRIPTION_MAX_LENGTH}자 이하로 줄여 주세요.`;
  if (field === 'type') return '타입을 골라 주세요.';
  if (code === 'REQUIRED') return '입력해 주세요.';
  return '입력값을 확인해 주세요.';
}
