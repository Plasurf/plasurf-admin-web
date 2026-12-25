import { TAXONOMY_DESCRIPTION_MAX_LENGTH, TAXONOMY_NAME_MAX_LENGTH } from '../../domain/taxonomy';
import { INVALID_CHARACTER, INVALID_CHARACTER_MESSAGE } from '../../domain/text';

/** 분류 입력 오류 문구 */
export function taxonomyErrorMessage(field: string, code: string): string {
  if (field === 'code' && code === 'DUPLICATE') return '이미 사용 중인 코드입니다.';
  // code의 INVALID_FORMAT
  if (field === 'code') return '영문 소문자로 시작하고 소문자·숫자·밑줄(_)로 2~32자를 입력해 주세요.';
  // 이름의 저장할 수 없는 문자는 INVALID_FORMAT(확정). 설명은 아직 정해지지 않아 INVALID_CHARACTER를 쓴다(가정).
  if (code === INVALID_CHARACTER || (field === 'name' && code === 'INVALID_FORMAT')) return INVALID_CHARACTER_MESSAGE;
  if (field === 'name' && code === 'TOO_LONG') return `이름은 ${TAXONOMY_NAME_MAX_LENGTH}자 이하로 줄여 주세요.`;
  if (field === 'name' && code === 'REQUIRED') return '이름을 입력해 주세요.';
  if (field === 'description' && code === 'TOO_LONG')
    return `설명은 ${TAXONOMY_DESCRIPTION_MAX_LENGTH}자 이하로 줄여 주세요.`;
  if (field === 'type') return '타입을 골라 주세요.';
  if (code === 'REQUIRED') return '입력해 주세요.';
  return '입력값을 확인해 주세요.';
}
