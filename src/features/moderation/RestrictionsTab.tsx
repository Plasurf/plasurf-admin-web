import { Link, useNavigate, useSearchParams } from 'react-router';
import { Center, Group, SegmentedControl, Stack, Table, Text } from '@mantine/core';
import { QueryError, SectionLoader } from '../../components/QueryStates';
import { formatDateTime } from '../../components/format';
import { REPORT_TARGET_LABELS, REPORT_TARGET_TYPES, type ReportTargetType } from '../../domain/moderation';
import { TargetTypeBadge, targetPath } from './parts';
import { useActiveRestrictions } from './queries';
import { TargetTitle, previewState } from './targetTitle';

/** 적용 중인 제한(GET /moderation-actions?activeOnly=true). 회원의 재검토 요청이 없으므로 운영자가 여기서 검토한다. */
export function RestrictionsTab() {
  const navigate = useNavigate();
  // 유형 필터는 주소에 둔다(새로 고침·뒤로 가기에도 유지된다).
  const [params, setParams] = useSearchParams();
  const typeParam = params.get('type') as ReportTargetType | null;
  const type = typeParam && REPORT_TARGET_TYPES.includes(typeParam) ? typeParam : 'all';
  const setType = (value: string) => {
    const next = new URLSearchParams(params);
    if (value !== 'all') next.set('type', value);
    else next.delete('type');
    setParams(next, { replace: true });
  };
  const restrictions = useActiveRestrictions(type === 'all' ? undefined : type);

  return (
    <Stack gap="md">
      <SegmentedControl
        w="fit-content"
        size="sm"
        value={type}
        onChange={setType}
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
                const state = action.targetPreview !== undefined ? previewState(action.targetPreview) : undefined;
                return (
                  <Table.Tr
                    key={action.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate(targetPath(action.targetType, action.targetId), { state })}
                  >
                    <Table.Td>
                      <Group gap={6} wrap="nowrap">
                        <TargetTypeBadge type={action.targetType} />
                        <Text
                          component={Link}
                          to={targetPath(action.targetType, action.targetId)}
                          state={state}
                          size="sm"
                          fw={500}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <TargetTitle type={action.targetType} id={action.targetId} preview={action.targetPreview} />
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
