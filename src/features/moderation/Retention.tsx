import { Badge, Text } from '@mantine/core';
import { IconClockHour4 } from '@tabler/icons-react';
import { formatDate } from '../../components/format';
import { RETENTION_DAYS, formatDaysLeft, retentionState } from '../../domain/retention';

/**
 * 파기 예정 표시. null은 적용 중인 제한의 근거라 아직 기한이 정해지지 않았다는 뜻이다.
 * compact: 목록용(임박·만료일 때만 배지, 그 밖에는 짧은 글자)
 */
export function RetentionLabel({ retainUntil, compact = false }: { retainUntil: string | null; compact?: boolean }) {
  const state = retentionState(retainUntil);
  if (state.kind === 'held') {
    return compact ? (
      <Text size="xs" c="dimmed">
        제한 종료 시 결정
      </Text>
    ) : (
      <Text size="sm">
        적용 중인 제한의 근거라 계속 보관합니다.{' '}
        <Text span size="xs" c="dimmed">
          제한이 끝나면 {RETENTION_DAYS}일 뒤 파기됩니다.
        </Text>
      </Text>
    );
  }
  if (state.kind === 'expired') {
    return (
      <Badge color="red" variant="light" size="sm">
        보관 기한 지남
      </Badge>
    );
  }
  if (state.kind === 'soon') {
    return (
      <Badge color="amber" variant="light" size="sm" leftSection={<IconClockHour4 size={11} />}>
        {formatDaysLeft(state.daysLeft)} · {formatDate(state.at)} 파기
      </Badge>
    );
  }
  return (
    <Text size={compact ? 'xs' : 'sm'} c={compact ? 'dimmed' : undefined}>
      {formatDate(state.at)} 파기 예정 ({formatDaysLeft(state.daysLeft)})
    </Text>
  );
}
