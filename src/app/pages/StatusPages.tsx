import { Link } from 'react-router';
import { Button, Stack, Text, Title } from '@mantine/core';

function StatusPage({ code, title, description }: { code: string; title: string; description: string }) {
  return (
    <Stack align="flex-start" gap="sm" py="xl">
      <Text c="dimmed" fw={600}>
        {code}
      </Text>
      <Title order={1} size="h2">
        {title}
      </Title>
      <Text c="dimmed">{description}</Text>
      <Button component={Link} to="/" variant="light" mt="sm">
        홈으로
      </Button>
    </Stack>
  );
}

export function ForbiddenPage() {
  return (
    <StatusPage
      code="403"
      title="접근 권한이 없습니다"
      description="현재 역할로는 이 화면을 사용할 수 없습니다. 필요한 역할은 OWNER 또는 다른 SUPERADMIN에게 요청하세요."
    />
  );
}

export function NotFoundPage() {
  return <StatusPage code="404" title="페이지를 찾을 수 없습니다" description="주소를 다시 확인해 주세요." />;
}
