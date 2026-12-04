import { Alert, Button, Center, Loader, Stack } from '@mantine/core';
import { IconAlertCircle, IconRefresh } from '@tabler/icons-react';
import { BrandSymbol } from './BrandLogo';

export function FullPageLoader() {
  return (
    <Center mih="100dvh">
      <Stack align="center" gap="md">
        <BrandSymbol size={48} decorative />
        <Loader size="sm" />
      </Stack>
    </Center>
  );
}

export function FullPageError({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <Center mih="100dvh" px="md">
      <Stack maw={420} w="100%">
        <Alert color="red" icon={<IconAlertCircle />} title="관리자 콘솔에 연결할 수 없습니다">
          일시적인 문제로 로그인 상태를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.
        </Alert>
        <Button leftSection={<IconRefresh size={16} />} onClick={onRetry} loading={retrying} variant="light">
          다시 시도
        </Button>
      </Stack>
    </Center>
  );
}
