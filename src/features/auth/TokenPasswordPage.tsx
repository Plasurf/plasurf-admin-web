import type { ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Stack, Text } from '@mantine/core';
import { isApiError } from '../../clients/errors';
import type { TokenPasswordInput } from '../../clients/ports';
import { AuthLayout } from './AuthLayout';
import { AuthNotice, genericErrorMessage } from './AuthNotice';
import { NewPasswordFields, applyPasswordFieldErrors, newPasswordSchema, type NewPasswordValues } from './newPassword';
import { sessionQueryKey } from './session';
import type { LoginNoticeReason } from './LoginPage';

/**
 * 이메일 링크의 토큰으로 비밀번호를 설정하는 화면(재설정·초대 수락 공통).
 * 토큰을 미리 검증하는 API가 없어서 링크 문제는 제출할 때 알 수 있다.
 */
export function TokenPasswordPage(props: {
  title: string;
  intro: ReactNode;
  submitLabel: string;
  submit: (input: TokenPasswordInput) => Promise<void>;
  /** 완료 후 로그인 화면에 보여줄 안내 */
  doneReason: LoginNoticeReason;
  /** 링크가 없거나 쓸 수 없을 때의 안내와 다음 행동 */
  invalidLink: ReactNode;
}) {
  const [params] = useSearchParams();
  const token = params.get('token');

  return (
    <AuthLayout title={props.title}>
      {token ? <TokenPasswordForm token={token} {...props} /> : props.invalidLink}
    </AuthLayout>
  );
}

function TokenPasswordForm({
  token,
  intro,
  submitLabel,
  submit,
  doneReason,
  invalidLink,
}: Parameters<typeof TokenPasswordPage>[0] & { token: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const form = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '', passwordConfirm: '' },
  });

  const mutation = useMutation({
    mutationFn: (values: NewPasswordValues) => submit({ token, password: values.password }),
    meta: { skipSessionExpiry: true },
    onSuccess: () => {
      // 재설정은 기존 세션을 폐기하므로 캐시된 세션을 버리고 로그인 화면에서 다시 확인한다.
      queryClient.removeQueries({ queryKey: sessionQueryKey });
      navigate(`/login?reason=${doneReason}`, { replace: true });
    },
    onError: (error) => {
      applyPasswordFieldErrors(error, form);
    },
  });

  const error = mutation.error;
  if (isApiError(error) && error.code === 'LINK_INVALID') return invalidLink;
  const showGenericError = error && !(isApiError(error) && error.code === 'PASSWORD_INVALID');

  return (
    <form onSubmit={form.handleSubmit((values) => mutation.mutate(values))} noValidate>
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          {intro}
        </Text>
        {showGenericError && (
          <AuthNotice tone="error">{genericErrorMessage(isApiError(error) ? error.status : undefined)}</AuthNotice>
        )}
        <NewPasswordFields form={form} />
        <Button type="submit" loading={mutation.isPending} fullWidth>
          {submitLabel}
        </Button>
      </Stack>
    </form>
  );
}
