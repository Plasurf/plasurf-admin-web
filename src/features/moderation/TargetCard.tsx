import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Group, Paper, Stack, Text } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { ReportSummaryCounts, ReportTargetType, TargetPreview } from '../../domain/moderation';
import { RestrictionBadge, TargetTypeBadge, targetPath } from './parts';
import { previewState } from './targetTitle';

/**
 * 신고 대상 요약 카드. 누르면 대상 화면(연결된 신고)으로 간다.
 * 대상의 현재 상태·버전·작성자는 관리자 API로 조회할 수 없어 보여주지 않는다.
 */
export function TargetCard({
  targetType,
  targetId,
  title,
  note,
  restricted,
  counts,
  preview,
}: {
  targetType: ReportTargetType;
  targetId: string;
  title: ReactNode;
  /** 제목의 기준 등 보조 설명 */
  note?: string;
  restricted: boolean;
  counts?: ReportSummaryCounts;
  /** 대상 화면으로 넘길 미리보기(알면) */
  preview?: TargetPreview;
}) {
  return (
    <Paper
      component={Link}
      to={targetPath(targetType, targetId)}
      state={preview !== undefined ? previewState(preview) : undefined}
      withBorder
      radius="md"
      p="md"
      style={{ display: 'block' }}
    >
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <Stack gap={4}>
          <Group gap={6}>
            <TargetTypeBadge type={targetType} />
            <Text fw={500}>{title}</Text>
            <RestrictionBadge restricted={restricted} />
          </Group>
          <Group gap="xs">
            {note && (
              <Text size="xs" c="dimmed">
                {note}
              </Text>
            )}
            {counts && (
              <Text size="xs" c="dimmed">
                신고 {counts.reportCount}건 · 고유 신고 계정 {counts.uniqueReporterAccountCount}
              </Text>
            )}
          </Group>
        </Stack>
        <Group gap={2} c="brand" wrap="nowrap">
          <Text size="xs">연결된 신고 보기</Text>
          <IconChevronRight size={16} />
        </Group>
      </Group>
    </Paper>
  );
}
