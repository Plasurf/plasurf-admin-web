import { Fragment, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ActionIcon, Button, Center, Group, Loader, SegmentedControl, Select, Stack, Table, Text } from '@mantine/core';
import { IconChevronDown, IconChevronRight } from '@tabler/icons-react';
import { QueryError, SectionLoader } from '../../components/QueryStates';
import { formatDateTime } from '../../components/format';
import {
  REPORT_TARGET_LABELS,
  REPORT_TARGET_TYPES,
  type ReportTargetSummary,
  type ReportTargetType,
} from '../../domain/moderation';
import { ReasonBadge, RestrictionBadge, TargetTypeBadge, targetPath } from './parts';
import { retentionState } from '../../domain/retention';
import { useReportTargets, useReports } from './queries';
import { previewState, previewTitle } from './targetTitle';
import { RetentionLabel } from './Retention';

/** 대상별로 묶은 신고 목록(제안 API). 행을 펼치면 그 대상의 신고가 나오고, 신고를 누르면 신고 내용으로 간다. */
export function ReportTargetsTab() {
  const [params, setParams] = useSearchParams();
  const type = params.get('type') as ReportTargetType | null;
  const status = params.get('status');
  const filters = {
    targetType: type && REPORT_TARGET_TYPES.includes(type) ? type : undefined,
    restricted: status === 'restricted' ? true : status === 'unrestricted' ? false : undefined,
  };
  const targets = useReportTargets(filters);
  const items = targets.data?.pages.flatMap((p) => p.items) ?? [];
  const [expanded, setExpanded] = useState<string | null>(null);

  const setFilter = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value && value !== 'all') next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <Stack gap="md">
      <Group gap="sm" wrap="wrap">
        <SegmentedControl
          size="sm"
          value={filters.targetType ?? 'all'}
          onChange={(value) => setFilter('type', value)}
          data={[
            { value: 'all', label: '전체' },
            ...REPORT_TARGET_TYPES.map((t) => ({ value: t, label: REPORT_TARGET_LABELS[t] })),
          ]}
        />
        <Select
          w={150}
          size="sm"
          aria-label="제한 상태"
          // 주소에 알 수 없는 값이 있으면 전체로 보여준다(조회도 전체로 한다).
          value={status === 'restricted' || status === 'unrestricted' ? status : 'all'}
          onChange={(value) => setFilter('status', value)}
          allowDeselect={false}
          data={[
            { value: 'all', label: '전체 상태' },
            { value: 'unrestricted', label: '제한 없음' },
            { value: 'restricted', label: '제한 중' },
          ]}
        />
      </Group>

      {targets.isPending ? (
        <SectionLoader />
      ) : targets.isError ? (
        <QueryError error={targets.error} onRetry={() => void targets.refetch()} />
      ) : items.length === 0 ? (
        <Center py="xl">
          <Text c="dimmed">조건에 맞는 신고 대상이 없습니다.</Text>
        </Center>
      ) : (
        <>
          <Table.ScrollContainer minWidth={760}>
            <Table verticalSpacing="sm" highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th w={36} />
                  <Table.Th>대상</Table.Th>
                  <Table.Th>신고</Table.Th>
                  <Table.Th>최근 신고</Table.Th>
                  <Table.Th>상태</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {items.map((target) => {
                  const key = `${target.targetType}:${target.targetId}`;
                  const open = expanded === key;
                  return (
                    <Fragment key={key}>
                      <Table.Tr style={{ cursor: 'pointer' }} onClick={() => setExpanded(open ? null : key)}>
                        <Table.Td>
                          <ActionIcon variant="subtle" color="gray" size="sm" aria-label={open ? '접기' : '펼치기'}>
                            {open ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
                          </ActionIcon>
                        </Table.Td>
                        <Table.Td maw={420}>
                          <Stack gap={2}>
                            <Group gap={6} wrap="nowrap">
                              <TargetTypeBadge type={target.targetType} />
                              <Text
                                component={Link}
                                to={targetPath(target.targetType, target.targetId)}
                                state={previewState(target.targetPreview)}
                                size="sm"
                                fw={500}
                                truncate
                                onClick={(e) => e.stopPropagation()}
                              >
                                {previewTitle(target.targetType, target.targetId, target.targetPreview)}
                              </Text>
                            </Group>
                          </Stack>
                        </Table.Td>
                        <Table.Td>
                          <Text size="sm">{target.reportCount}건</Text>
                          <Text size="xs" c="dimmed">
                            고유 신고 계정 {target.uniqueReporterAccountCount}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          <Text size="sm">{formatDateTime(target.latestReportedAt)}</Text>
                        </Table.Td>
                        <Table.Td>
                          <Stack gap={4} align="flex-start">
                            <RestrictionBadge restricted={!!target.activeRestrictionId} />
                            {/* 14일 안에 파기될 신고가 있으면 알린다(증빙이 사라지기 전에 판단하도록). */}
                            {target.nextPurgeAt && retentionState(target.nextPurgeAt).kind !== 'scheduled' && (
                              <RetentionLabel retainUntil={target.nextPurgeAt} compact />
                            )}
                          </Stack>
                        </Table.Td>
                      </Table.Tr>
                      {open && (
                        <Table.Tr>
                          <Table.Td />
                          <Table.Td colSpan={4} bg="gray.0">
                            <TargetReports target={target} />
                          </Table.Td>
                        </Table.Tr>
                      )}
                    </Fragment>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          {targets.hasNextPage && (
            <Center>
              <Button
                variant="default"
                onClick={() => void targets.fetchNextPage()}
                loading={targets.isFetchingNextPage}
              >
                더 보기
              </Button>
            </Center>
          )}
        </>
      )}
    </Stack>
  );
}

/** 펼친 대상의 신고들. 누르면 신고 내용으로 간다. */
function TargetReports({ target }: { target: ReportTargetSummary }) {
  const navigate = useNavigate();
  const reports = useReports({ targetType: target.targetType, targetId: target.targetId });
  if (reports.isPending) return <Loader size="xs" />;
  if (reports.isError) return <QueryError error={reports.error} onRetry={() => void reports.refetch()} />;
  return (
    <Stack gap={4}>
      {reports.data.map((report) => (
        <Group
          key={report.id}
          justify="space-between"
          px="xs"
          py={6}
          bdrs="sm"
          bg="white"
          style={{ cursor: 'pointer', border: '1px solid var(--mantine-color-gray-2)' }}
          onClick={() => navigate(`/reports/${report.id}`)}
        >
          <Group gap="sm">
            <ReasonBadge reason={report.reason} />
            <Text size="sm">{formatDateTime(report.createdAt)} 접수</Text>
            <RetentionLabel retainUntil={report.retainUntil} compact />
          </Group>
          <Text size="xs" c="brand">
            신고 내용 보기
          </Text>
        </Group>
      ))}
      <Text
        component={Link}
        to={targetPath(target.targetType, target.targetId)}
        state={previewState(target.targetPreview)}
        size="xs"
        c="dimmed"
        mt={4}
      >
        대상 화면에서 증빙·조치 이력 보기 →
      </Text>
    </Stack>
  );
}
