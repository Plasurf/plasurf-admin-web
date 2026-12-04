import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Anchor, Button, PasswordInput, Stack, TextInput } from '@mantine/core';
import { useClients } from '../../clients/ClientProvider';
import { isApiError } from '../../clients/errors';
import type { LoginInput } from '../../clients/ports';
import { FullPageLoader } from '../../components/FullPageStates';
import { AuthLayout } from './AuthLayout';
import { AuthNotice, genericErrorMessage, type AuthNoticeTone } from './AuthNotice';
import { safeNextPath } from './safeNextPath';
import { sessionQueryKey, useSession } from './session';
import { clearSessionEnd } from './sessionEnd';

/**
 * 로그인에서는 비밀번호 길이(15~128자)를 검사하지 않는다.
 * 길이 기준은 비밀번호를 설정할 때만 적용하고, 로그인 판정은 서버에 맡긴다.
 * 비밀번호의 앞뒤 공백도 그대로 보낸다.
 */
const loginSchema = z.object({
  email: z.string().trim().min(1, '이메일을 입력해 주세요.').pipe(z.email('이메일 형식을 확인해 주세요.')),
  password: z.string().min(1, '비밀번호를 입력해 주세요.'),
});

/** 로그인 화면으로 보낼 때 함께 넘기는 안내 사유 (?reason=) */
export type LoginNoticeReason = 'expired' | 'password-reset' | 'activated';

const REASON_NOTICES: Record<LoginNoticeReason, Notice> = {
  expired: { tone: 'session', message: '세션이 만료되었습니다. 다시 로그인해 주세요.' },
  'password-reset': { tone: 'success', message: '비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.' },
  activated: { tone: 'success', message: '관리자 계정이 활성화되었습니다. 설정한 비밀번호로 로그인해 주세요.' },
};

function parseReason(raw: string | null): LoginNoticeReason | null {
  return raw && raw in REASON_NOTICES ? (raw as LoginNoticeReason) : null;
}

export function LoginPage() {
  const [params] = useSearchParams();
  const next = safeNextPath(params.get('next'));
  const session = useSession();

  if (session.data) return <Navigate to={next} replace />;
  if (session.isPending) return <FullPageLoader />;

  return (
    <AuthLayout title="관리자 로그인">
      <LoginForm reason={parseReason(params.get('reason'))} sessionCheckFailed={session.isError} />
    </AuthLayout>
  );
}

function LoginForm({ reason, sessionCheckFailed }: { reason: LoginNoticeReason | null; sessionCheckFailed: boolean }) {
  const { auth } = useClients();
  const queryClient = useQueryClient();
  const retry = useRetryCountdown();

  const form = useForm<z.input<typeof loginSchema>, unknown, LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const login = useMutation({
    mutationFn: (input: LoginInput) => auth.login(input),
    meta: { skipSessionExpiry: true },
    onSuccess: (session) => {
      clearSessionEnd();
      // 세션이 채워지면 LoginPage가 다음 경로로 이동시킨다.
      queryClient.setQueryData(sessionQueryKey, session);
    },
    onError: (error) => {
      if (isApiError(error) && error.status === 429) retry.start(error.retryAfterSeconds ?? 30);
      form.resetField('password');
      form.setFocus('password');
    },
  });

  const notice = getNotice({ error: login.error, retryRemaining: retry.remaining, reason, sessionCheckFailed });

  return (
    <form onSubmit={form.handleSubmit((values) => login.mutate(values))} noValidate>
      <Stack gap="md">
        {notice && <AuthNotice tone={notice.tone}>{notice.message}</AuthNotice>}
        <TextInput
          label="이메일"
          type="email"
          autoComplete="username"
          autoFocus
          {...form.register('email')}
          error={form.formState.errors.email?.message}
        />
        <PasswordInput
          label="비밀번호"
          autoComplete="current-password"
          {...form.register('password')}
          error={form.formState.errors.password?.message}
        />
        <Button type="submit" loading={login.isPending} disabled={retry.remaining > 0} fullWidth>
          {retry.remaining > 0 ? `${formatSeconds(retry.remaining)} 후 다시 시도` : '로그인'}
        </Button>
        <Anchor component={Link} to="/password-reset" size="sm" ta="center">
          비밀번호를 잊으셨나요?
        </Anchor>
      </Stack>
    </form>
  );
}

type Notice = { tone: AuthNoticeTone; message: string };

function getNotice(args: {
  error: unknown;
  retryRemaining: number;
  reason: LoginNoticeReason | null;
  sessionCheckFailed: boolean;
}): Notice | null {
  const { error, retryRemaining, reason, sessionCheckFailed } = args;
  if (error) {
    if (isApiError(error) && error.status === 401) {
      return { tone: 'error', message: '이메일 또는 비밀번호가 올바르지 않습니다.' };
    }
    if (isApiError(error) && error.status === 429) {
      return retryRemaining > 0
        ? {
            tone: 'warning',
            message: `로그인 시도가 많아 잠시 제한되었습니다. ${formatSeconds(retryRemaining)} 후 다시 시도해 주세요.`,
          }
        : { tone: 'info', message: '다시 로그인할 수 있습니다.' };
    }
    return { tone: 'error', message: genericErrorMessage(isApiError(error) ? error.status : undefined) };
  }
  if (reason) return REASON_NOTICES[reason];
  if (sessionCheckFailed)
    return { tone: 'warning', message: '로그인 상태를 확인하지 못했습니다. 다시 로그인해 주세요.' };
  return null;
}

function useRetryCountdown() {
  const [until, setUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (until === null) return;
    const id = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= until) setUntil(null);
    }, 1000);
    return () => window.clearInterval(id);
  }, [until]);

  return {
    remaining: until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000)),
    start(seconds: number) {
      const current = Date.now();
      setNow(current);
      setUntil(current + seconds * 1000);
    },
  };
}

function formatSeconds(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes === 0) return `${seconds}초`;
  return seconds === 0 ? `${minutes}분` : `${minutes}분 ${seconds}초`;
}
