import { Alert, Button, Center, Group, Loader, Stack, Text } from '@mantine/core';
import { IconAlertCircle, IconRefresh } from '@tabler/icons-react';
import { isApiError } from '../clients/errors';

export function SectionLoader() {
  return (
    <Center py="xl">
      <Loader size="sm" />
    </Center>
  );
}

/** 조회 실패. 401은 전역에서 로그인 화면으로 보내므로 여기서는 403·404·그 밖을 구분한다. */
export function QueryError({
  error,
  onRetry,
  notFoundMessage,
}: {
  error: unknown;
  onRetry?: () => void;
  notFoundMessage?: string;
}) {
  const status = isApiError(error) ? error.status : undefined;
  const message =
    status === 403
      ? '현재 역할로는 이 정보를 볼 수 없습니다.'
      : status === 404
        ? (notFoundMessage ?? '대상을 찾을 수 없습니다.')
        : '정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
  const retryable = status === undefined || status >= 500;
  return (
    <Alert color={status === 404 ? 'gray' : 'red'} icon={<IconAlertCircle />}>
      <Group justify="space-between" gap="sm">
        <Stack gap={2}>
          <span>{message}</span>
          <RequestId error={error} />
        </Stack>
        {retryable && onRetry && (
          <Button size="compact-sm" variant="light" leftSection={<IconRefresh size={14} />} onClick={onRetry}>
            다시 시도
          </Button>
        )}
      </Group>
    </Alert>
  );
}

/** 문의할 때 쓸 요청 ID(X-Request-Id와 같은 값). 오류 본문에 있을 때만 보여준다. */
export function RequestId({ error }: { error: unknown }) {
  if (!isApiError(error) || !error.requestId) return null;
  return (
    <Text size="xs" c="dimmed" ff="monospace">
      요청 ID {error.requestId}
    </Text>
  );
}
