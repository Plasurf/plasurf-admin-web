import { z } from 'zod';
import { EMAIL_PATTERN, normalizeEmail } from '../domain/adminAccounts';

/**
 * 이메일 입력(로그인·재설정 요청·관리자 초대). 서버(mock)와 같은 EMAIL_PATTERN으로 판정해,
 * 화면이 통과시킨 값을 서버가 형식 오류로 거절하거나 그 반대가 되지 않게 한다.
 */
export const emailSchema = z
  .string()
  .trim()
  .min(1, '이메일을 입력해 주세요.')
  .refine((v) => EMAIL_PATTERN.test(normalizeEmail(v)), '이메일 형식을 확인해 주세요.');
