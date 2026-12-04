import { Link } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { Anchor, Button, Stack, Text, TextInput } from '@mantine/core';
import { useClients } from '../../clients/ClientProvider';
import { isApiError } from '../../clients/errors';
import { RequestId } from '../../components/QueryStates';
import { AuthLayout } from './AuthLayout';
import { AuthNotice, genericErrorMessage } from './AuthNotice';
import { TokenPasswordPage } from './TokenPasswordPage';
import { formatSeconds, useRetryCountdown } from './useRetryCountdown';

const requestSchema = z.object({
  email: z.string().trim().min(1, '이메일을 입력해 주세요.').pipe(z.email('이메일 형식을 확인해 주세요.')),
});
type RequestValues = z.output<typeof requestSchema>;

/** 재설정 링크 요청. 계정이 있는지는 응답으로 구분하지 않는다. */
export function PasswordResetRequestPage() {
  const { auth } = useClients();
  const form = useForm<z.input<typeof requestSchema>, unknown, RequestValues>({
    resolver: zodResolver(requestSchema),
    defaultValues: { email: '' },
  });
  const retry = useRetryCountdown();
  const mutation = useMutation({
    mutationFn: (values: RequestValues) => auth.requestPasswordReset(values),
    onError: (error) => {
      // 접속 출처 한도(직전 60분 10회)를 넘으면 429와 Retry-After가 온다.
      if (isApiError(error) && error.status === 429) retry.start(error.retryAfterSeconds ?? 60);
      // 화면 검사를 통과했어도 서버가 이메일 형식을 거절하면(400 VALIDATION_FAILED) 입력란에 알린다.
      if (isInvalidEmail(error))
        form.setError('email', { message: '이메일 형식을 확인해 주세요.' }, { shouldFocus: true });
    },
  });
  const limited = isApiError(mutation.error) && mutation.error.status === 429;
  const showGenericError = mutation.isError && !isInvalidEmail(mutation.error);

  if (mutation.isSuccess) {
    return (
      <AuthLayout title="메일을 확인해 주세요">
        <Stack gap="md">
          <Text size="sm">
            비밀번호 재설정 요청을 접수했습니다. <b>{mutation.variables.email}</b> 주소가 활성 관리자 계정에 등록되어
            있고 발송 한도 이내라면 재설정 링크를 보내드립니다.
          </Text>
          <Text size="sm" c="dimmed">
            링크는 한 번만 사용할 수 있고 30분 뒤 만료됩니다. 메일이 오지 않으면 주소를 확인한 뒤 다시 요청해 주세요.
            같은 주소로는 1시간에 3번까지 보냅니다.
          </Text>
          <Button variant="light" onClick={() => mutation.reset()}>
            다시 요청
          </Button>
          <BackToLogin />
        </Stack>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="비밀번호 재설정">
      <form onSubmit={form.handleSubmit((values) => mutation.mutate(values))} noValidate>
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            관리자 계정의 등록 이메일을 입력하면 비밀번호를 다시 설정할 수 있는 링크를 보내드립니다.
          </Text>
          {limited ? (
            <AuthNotice tone="warning">
              {retry.remaining > 0
                ? `요청이 많아 잠시 제한되었습니다. ${formatSeconds(retry.remaining)} 후 다시 요청할 수 있습니다.`
                : '다시 요청할 수 있습니다.'}
            </AuthNotice>
          ) : (
            showGenericError && (
              <AuthNotice tone="error">
                {genericErrorMessage(isApiError(mutation.error) ? mutation.error.status : undefined)}
                <RequestId error={mutation.error} />
              </AuthNotice>
            )
          )}
          <TextInput
            label="이메일"
            type="email"
            autoComplete="username"
            autoFocus
            {...form.register('email')}
            error={form.formState.errors.email?.message}
          />
          <Button type="submit" loading={mutation.isPending} disabled={retry.remaining > 0} fullWidth>
            {retry.remaining > 0 ? `${formatSeconds(retry.remaining)} 후 다시 요청` : '재설정 링크 받기'}
          </Button>
          <BackToLogin />
        </Stack>
      </form>
    </AuthLayout>
  );
}

function isInvalidEmail(error: unknown): boolean {
  return isApiError(error) && error.status === 400 && error.code === 'VALIDATION_FAILED';
}

export function PasswordResetConfirmPage() {
  const { auth } = useClients();
  return (
    <TokenPasswordPage
      title="새 비밀번호 설정"
      purpose="passwordReset"
      intro="새 비밀번호를 설정하면 이 계정으로 로그인된 모든 관리자 세션이 종료됩니다."
      submitLabel="비밀번호 변경"
      submit={(input) => auth.resetPassword(input)}
      doneReason="password-reset"
      invalidLink={
        <Stack gap="md">
          <AuthNotice tone="error" title="사용할 수 없는 링크입니다">
            링크가 만료되었거나 이미 사용되었습니다. 재설정 링크를 다시 요청해 주세요.
          </AuthNotice>
          <Button component={Link} to="/password-reset" variant="light">
            재설정 링크 다시 받기
          </Button>
          <BackToLogin />
        </Stack>
      }
    />
  );
}

function BackToLogin() {
  return (
    <Anchor component={Link} to="/login" size="sm" ta="center">
      로그인으로 돌아가기
    </Anchor>
  );
}
