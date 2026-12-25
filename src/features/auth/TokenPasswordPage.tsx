import { RequestId } from '../../components/QueryStates';
import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useReferrerPolicy } from '../../lib/useReferrerPolicy';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Center, Loader, Stack, Text, TextInput } from '@mantine/core';
import { useClients } from '../../clients/ClientProvider';
import { isApiError } from '../../clients/errors';
import type { LinkPurpose, LinkValidation, TokenPasswordInput } from '../../clients/ports';
import { formatDateTime } from '../../components/format';
import { AuthLayout } from './AuthLayout';
import { AuthNotice, genericErrorMessage } from './AuthNotice';
import { NewPasswordFields, applyPasswordFieldErrors, newPasswordSchema, type NewPasswordValues } from './newPassword';
import { hasLinkToken, readLinkToken, stripLinkToken } from './linkToken';
import { endSession } from './sessionActions';
import type { LoginNoticeReason } from './LoginPage';

/**
 * 이메일 링크의 토큰으로 비밀번호를 설정하는 화면(재설정·초대 수락 공통).
 * 화면을 열 때 링크를 먼저 확인하고(POST /auth/link-validations), 쓸 수 없으면 입력 전에 안내한다.
 * 입력하는 사이 만료될 수 있으므로 제출할 때의 LINK_INVALID 처리도 유지한다.
 */
export function TokenPasswordPage(props: {
  title: string;
  purpose: LinkPurpose;
  intro: ReactNode;
  submitLabel: string;
  submit: (input: TokenPasswordInput) => Promise<void>;
  /** 완료 후 로그인 화면에 보여줄 안내 */
  doneReason: LoginNoticeReason;
  /** 링크가 없거나 쓸 수 없을 때의 안내와 다음 행동 */
  invalidLink: ReactNode;
}) {
  // 링크 화면은 명세대로 Referer를 보내지 않는다(infrastructure/deployment.md).
  useReferrerPolicy('no-referrer');
  const token = useLinkToken();

  return (
    <AuthLayout title={props.title}>
      {token ? <LinkGate key={token} token={token} {...props} /> : props.invalidLink}
    </AuthLayout>
  );
}

/**
 * 링크의 토큰을 읽어 메모리(state)에 두고 주소에서 지운다.
 * 지운 뒤에도 같은 화면에 머무는 동안 토큰을 유지하고, 다른 링크로 들어오면 새 토큰으로 바꾼다.
 */
function useLinkToken(): string | null {
  const location = useLocation();
  const navigate = useNavigate();
  const inUrl = readLinkToken(location);
  const [token, setToken] = useState(inUrl);
  if (inUrl && inUrl !== token) setToken(inUrl);

  const mustStrip = hasLinkToken(location);
  useEffect(() => {
    if (!mustStrip) return;
    navigate({ pathname: location.pathname, ...stripLinkToken(location) }, { replace: true });
  }, [mustStrip, location, navigate]);

  return token;
}

type PageProps = Parameters<typeof TokenPasswordPage>[0];

/** 링크를 먼저 확인한다. 확인하지 못하면(일시 장애) 폼을 보여주고 제출할 때 다시 확인한다. */
function LinkGate({ token, ...props }: PageProps & { token: string }) {
  const { auth } = useClients();
  const check = useQuery({
    queryKey: ['auth', 'link', props.purpose, token],
    queryFn: () => auth.validateLink({ token, purpose: props.purpose }),
    retry: false,
    staleTime: Infinity,
  });
  if (check.isPending) {
    return (
      <Center py="lg">
        <Loader size="sm" />
      </Center>
    );
  }
  // 404 LINK_INVALID만 쓸 수 없는 링크로 본다. 그 밖의 실패는 폼을 보여주고 제출할 때 다시 확인한다.
  if (isApiError(check.error) && check.error.code === 'LINK_INVALID') return props.invalidLink;
  return <TokenPasswordForm token={token} link={check.data ?? null} checkFailed={check.isError} {...props} />;
}

function TokenPasswordForm({
  token,
  link,
  checkFailed,
  intro,
  submitLabel,
  submit,
  doneReason,
  invalidLink,
}: PageProps & { token: string; link: LinkValidation | null; checkFailed: boolean }) {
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
      // 재설정은 기존 세션을 폐기하므로 이 탭의 세션도 끝낸다(안내는 로그인 화면의 reason으로 한다).
      endSession(queryClient, 'logout');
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
        {checkFailed && (
          <AuthNotice tone="warning">링크를 미리 확인하지 못했습니다. 비밀번호를 설정할 때 다시 확인합니다.</AuthNotice>
        )}
        {link?.email && (
          // 비밀번호 관리자가 계정을 저장할 수 있도록 username 필드로 둔다.
          <TextInput label="초대받은 이메일" value={link.email} readOnly autoComplete="username" />
        )}
        {link?.expiresAt && (
          <Text size="xs" c="dimmed">
            이 링크는 {formatDateTime(link.expiresAt)}까지 사용할 수 있습니다.
          </Text>
        )}
        {showGenericError && (
          <AuthNotice tone="error">
            {genericErrorMessage(isApiError(error) ? error.status : undefined)}
            <RequestId error={error} />
          </AuthNotice>
        )}
        <NewPasswordFields form={form} />
        <Button type="submit" loading={mutation.isPending} fullWidth>
          {submitLabel}
        </Button>
      </Stack>
    </form>
  );
}
