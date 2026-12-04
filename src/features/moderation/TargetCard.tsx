import { Link } from 'react-router';
import { Badge, Group, Paper, Stack, Text } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { ReportTargetDetail } from '../../domain/moderation';
import { RestrictionBadge, TargetTypeBadge, targetPath } from './parts';

/** 신고 대상 요약 카드. 누르면 대상 화면(연결된 신고)으로 간다. */
export function TargetCard({ target, reportedVersion }: { target: ReportTargetDetail; reportedVersion?: string }) {
  const changed = reportedVersion && target.current.version && reportedVersion !== target.current.version;
  return (
    <Paper
      component={Link}
      to={targetPath(target.targetType, target.targetId)}
      withBorder
      radius="md"
      p="md"
      style={{ display: 'block' }}
    >
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <Stack gap={4}>
          <Group gap={6}>
            <TargetTypeBadge type={target.targetType} />
            <Text fw={500}>{target.preview.title}</Text>
            <RestrictionBadge restricted={!!target.activeRestrictionId} />
          </Group>
          {target.preview.excerpt && (
            <Text size="sm" c="dimmed" lineClamp={2}>
              {target.preview.excerpt}
            </Text>
          )}
          <Group gap="xs">
            {target.targetType !== 'profile' && (
              <Text size="xs" c="dimmed">
                작성자 @{target.owner.username ?? '(알 수 없음)'}
                {target.owner.state === 'deleted' && ' (삭제된 프로필)'}
              </Text>
            )}
            {target.current.state === 'deleted' ? (
              <Badge size="xs" color="gray">
                대상 삭제됨
              </Badge>
            ) : (
              <Text size="xs" c="dimmed">
                현재 버전 v{target.current.version}
              </Text>
            )}
            {changed && (
              <Badge size="xs" color="yellow" variant="light">
                신고 이후 내용이 바뀜
              </Badge>
            )}
            <Text size="xs" c="dimmed">
              신고 {target.reportCount}건 · 고유 신고 계정 {target.uniqueReporterAccountCount}
            </Text>
          </Group>
        </Stack>
        <Group gap={2} c="indigo" wrap="nowrap">
          <Text size="xs">연결된 신고 보기</Text>
          <IconChevronRight size={16} />
        </Group>
      </Group>
    </Paper>
  );
}
