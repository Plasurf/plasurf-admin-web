import { z } from 'zod';
import type { UseFormReturn } from 'react-hook-form';
import { PasswordInput, Stack, Text } from '@mantine/core';
import { isApiError } from '../../clients/errors';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  checkPasswordLength,
  codePointLength,
  hasSurroundingWhitespace,
} from '../../domain/password';

/** fieldErrors의 password 코드 (design/api/README.md#비밀번호와-사용자명-오류) */
const PASSWORD_MESSAGES: Record<string, string> = {
  TOO_SHORT: `${PASSWORD_MIN_LENGTH}자 이상 입력해 주세요.`,
  TOO_LONG: `${PASSWORD_MAX_LENGTH}자 이하로 입력해 주세요.`,
  BLOCKED: '흔하거나 유출된 비밀번호라 사용할 수 없습니다. 다른 비밀번호를 입력해 주세요.',
};

export function passwordMessage(code: string): string {
  return PASSWORD_MESSAGES[code] ?? '사용할 수 없는 비밀번호입니다.';
}

/** 비밀번호는 trim 하지 않는다. 길이는 NFC 코드 포인트로 센다. */
export const newPasswordSchema = z
  .object({
    password: z.string().superRefine((value, ctx) => {
      if (value.length === 0) return ctx.addIssue({ code: 'custom', message: '새 비밀번호를 입력해 주세요.' });
      const violation = checkPasswordLength(value);
      if (violation) ctx.addIssue({ code: 'custom', message: passwordMessage(violation) });
    }),
    passwordConfirm: z.string(),
  })
  .refine((values) => values.password === values.passwordConfirm, {
    path: ['passwordConfirm'],
    message: '비밀번호가 일치하지 않습니다.',
  });

export type NewPasswordValues = z.infer<typeof newPasswordSchema>;

/** 서버의 비밀번호 거절 사유를 필드 오류로 옮긴다. 옮겼으면 true */
export function applyPasswordFieldErrors(error: unknown, form: UseFormReturn<NewPasswordValues>): boolean {
  if (!isApiError(error) || error.code !== 'PASSWORD_INVALID') return false;
  const fieldError = error.fieldErrors.find((e) => e.field === 'password');
  form.setError('password', { message: passwordMessage(fieldError?.code ?? '') }, { shouldFocus: true });
  return true;
}

export function NewPasswordFields({ form }: { form: UseFormReturn<NewPasswordValues> }) {
  const password = form.watch('password') ?? '';
  const length = codePointLength(password);
  const { errors } = form.formState;

  return (
    <Stack gap="md">
      <PasswordInput
        label="새 비밀번호"
        autoComplete="new-password"
        autoFocus
        {...form.register('password')}
        error={errors.password?.message}
        description={
          <Stack gap={2} component="span">
            <Text component="span" size="xs" c="dimmed">
              {PASSWORD_MIN_LENGTH}~{PASSWORD_MAX_LENGTH}자 · 문자 조합 제한 없음 · 공백 사용 가능 ({length}자)
            </Text>
            {hasSurroundingWhitespace(password) && (
              <Text component="span" size="xs" c="amber.6">
                앞뒤에 공백이 있습니다. 공백도 비밀번호에 포함됩니다.
              </Text>
            )}
          </Stack>
        }
      />
      <PasswordInput
        label="새 비밀번호 확인"
        autoComplete="new-password"
        {...form.register('passwordConfirm')}
        error={errors.passwordConfirm?.message}
      />
    </Stack>
  );
}
