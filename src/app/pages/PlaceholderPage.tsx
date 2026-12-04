import { Stack, Text, Title } from '@mantine/core';

export function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <Stack gap="xs">
      <Title order={1} size="h2">
        {title}
      </Title>
      <Text c="dimmed">{description}</Text>
      <Text mt="md">이 화면은 아직 준비 중입니다.</Text>
    </Stack>
  );
}
