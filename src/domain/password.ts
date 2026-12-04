/**
 * 관리자·회원 공통 비밀번호 기준. policies/product-policy.md#비밀번호와-로그인-실패
 * - NFC 정규화 후 유니코드 코드 포인트 기준 15~128자
 * - 앞뒤 공백을 포함한 모든 문자를 그대로 사용 (trim 하지 않음)
 * - 문자 조합은 강제하지 않음. 흔하거나 유출된 비밀번호 거절은 서버가 판정
 */
import { textLength } from './text';

export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordRuleViolation = 'PASSWORD_TOO_SHORT' | 'PASSWORD_TOO_LONG';

/** 비밀번호는 앞뒤 공백을 유지한 채 NFC 코드 포인트 수를 센다. */
export function codePointLength(value: string): number {
  return textLength(value, { trim: false });
}

export function checkPasswordLength(password: string): PasswordRuleViolation | null {
  const length = codePointLength(password);
  if (length < PASSWORD_MIN_LENGTH) return 'PASSWORD_TOO_SHORT';
  if (length > PASSWORD_MAX_LENGTH) return 'PASSWORD_TOO_LONG';
  return null;
}

export function hasSurroundingWhitespace(value: string): boolean {
  return value.length > 0 && value !== value.trim();
}
