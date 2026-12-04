import type { ReactNode } from 'react';
import { Center, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { BrandLogo } from '../../components/BrandLogo';
import { EnvBadges } from '../../components/EnvBadges';

/** 로그인·비밀번호 설정처럼 세션 없이 보는 화면의 공통 틀 */
export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Center mih="100dvh" px="md" py="xl" bg="gray.0">
      <Stack w="100%" maw={400} gap="md">
        <Group justify="space-between" wrap="nowrap">
          <Group gap={8} wrap="nowrap" align="center">
            <BrandLogo height={28} />
            <Text fw={600} c="dimmed">
              Admin
            </Text>
          </Group>
          <EnvBadges />
        </Group>
        <Paper withBorder radius="md" p="xl" shadow="xs">
          <Title order={2} size="h3" mb="lg">
            {title}
          </Title>
          {children}
        </Paper>
      </Stack>
    </Center>
  );
}
