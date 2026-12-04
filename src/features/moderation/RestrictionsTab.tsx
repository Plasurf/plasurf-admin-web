import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Center, Group, SegmentedControl, Stack, Table, Text } from '@mantine/core';
import { QueryError, SectionLoader } from '../../components/QueryStates';
import { formatDateTime } from '../../components/format';
import { REPORT_TARGET_LABELS, REPORT_TARGET_TYPES, shortId, type ReportTargetType } from '../../domain/moderation';
import { TargetTypeBadge, targetPath } from './parts';
import { useActiveRestrictions, useRestrictedTargets } from './queries';

/** 적용 중인 제한(GET /moderation-actions?activeOnly=true). 회원의 재검토 요청이 없으므로 운영자가 여기서 검토한다. */
export function RestrictionsTab() {
  const navigate = useNavigate();
  const [type, setType] = useState<ReportTargetType | 'all'>('all');
  const restrictions = useActiveRestrictions(type === 'all' ? undefined : type);
  // 조치 응답에는 대상 미리보기가 없어 대상별 신고 목록(제안 API)과 이어 붙인다.
  const targets = useRestrictedTargets();
  const previewOf = (actionId: string) => targets.data?.find((t) => t.activeRestrictionId === actionId)?.preview;

  return (
    <Stack gap="md">
      <SegmentedControl
        w="fit-content"
        size="sm"
        value={type}
        onChange={(value) => setType(value as ReportTargetType | 'all')}
        data={[
          { value: 'all', label: '전체' },
          ...REPORT_TARGET_TYPES.map((t) => ({ value: t, label: REPORT_TARGET_LABELS[t] })),
        ]}
      />
      {restrictions.isPending ? (
        <SectionLoader />
      ) : restrictions.isError ? (
        <QueryError error={restrictions.error} onRetry={() => void restrictions.refetch()} />
      ) : restrictions.data.length === 0 ? (
        <Center py="xl">
          <Text c="dimmed">적용 중인 노출 제한이 없습니다.</Text>
        </Center>
      ) : (
        <Table.ScrollContainer minWidth={720}>
          <Table verticalSpacing="sm" highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>대상</Table.Th>
                <Table.Th>판단 근거</Table.Th>
                <Table.Th>근거 신고</Table.Th>
                <Table.Th>제한 시각</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {restrictions.data.map((action) => {
                const preview = previewOf(action.id);
                return (
                  <Table.Tr
                    key={action.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate(targetPath(action.targetType, action.targetId))}
                  >
                    <Table.Td>
                      <Group gap={6} wrap="nowrap">
                        <TargetTypeBadge type={action.targetType} />
                        <Text
                          component={Link}
                          to={targetPath(action.targetType, action.targetId)}
                          size="sm"
                          fw={500}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {preview?.title ?? shortId(action.targetId)}
                        </Text>
                      </Group>
                    </Table.Td>
                    <Table.Td maw={360}>
                      <Text size="sm" lineClamp={2}>
                        {action.reason}
                      </Text>
                    </Table.Td>
                    <Table.Td>{action.reportIds.length}건</Table.Td>
                    <Table.Td>{formatDateTime(action.createdAt)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
    </Stack>
  );
}
