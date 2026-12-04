import { Badge, Group } from '@mantine/core';
import { apiMode } from '../clients';

const ENV = {
  local: { label: 'LOCAL', color: 'gray' },
  development: { label: 'DEV', color: 'blue' },
  staging: { label: 'STAGING', color: 'orange' },
  production: { label: 'PROD', color: 'red' },
} as const;

/** 운영 환경 오조작을 막기 위해 현재 환경을 항상 표시한다. */
export function EnvBadges() {
  const env = ENV[import.meta.env.VITE_APP_ENV ?? 'local'] ?? ENV.local;
  return (
    <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
      <Badge color={env.color} variant="filled" size="sm">
        {env.label}
      </Badge>
      {apiMode === 'mock' && (
        <Badge color="grape" variant="light" size="sm">
          MOCK
        </Badge>
      )}
    </Group>
  );
}
