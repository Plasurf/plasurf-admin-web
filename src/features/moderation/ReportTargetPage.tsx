import { Link, useNavigate, useParams } from 'react-router';
import { Box, Button, Group, SimpleGrid, Stack, Table, Text } from '@mantine/core';
import { IconGavel, IconLockOpen } from '@tabler/icons-react';
import { PageHeader } from '../../components/PageHeader';
import { QueryError, SectionLoader } from '../../components/QueryStates';
import { formatDateTime } from '../../components/format';
import { hasPermission } from '../../domain/permissions';
import {
  REPORT_TARGET_TYPES,
  type AdminReportSummary,
  type ReportTargetDetail,
  type ReportTargetType,
} from '../../domain/moderation';
import { useCurrentSession } from '../auth/session';
import {
  ActionHistory,
  Field,
  ReasonBadge,
  RestrictionBadge,
  Section,
  SnapshotView,
  TargetTypeBadge,
  actionPath,
  targetPath,
} from './parts';
import { latestRetention } from '../../domain/retention';
import { useReportCounts, useReportTarget, useReports, useSnapshots, useTargetActions } from './queries';
import { RetentionLabel } from './Retention';

/** 신고 대상: 연결된 신고, 버전별 증빙, 조치 이력. 여기서 조치를 작성한다. */
export function ReportTargetPage() {
  const { targetType = '', targetId = '' } = useParams();
  const type = REPORT_TARGET_TYPES.includes(targetType as ReportTargetType)
    ? (targetType as ReportTargetType)
    : 'profile';
  const target = useReportTarget(type, targetId);
  if (target.isPending) return <SectionLoader />;
  if (target.isError) {
    return (
      <>
        <PageHeader title="신고 대상" back={{ to: '/reports', label: '신고 목록' }} />
        <QueryError
          error={target.error}
          onRetry={() => void target.refetch()}
          notFoundMessage="신고 대상을 찾을 수 없습니다."
        />
      </>
    );
  }
  return <TargetDetail target={target.data} />;
}

function TargetDetail({ target }: { target: ReportTargetDetail }) {
  const { admin } = useCurrentSession();
  const reports = useReports({ targetType: target.targetType, targetId: target.targetId });
  // 프로필 조치에는 그 프로필이 작성한 콘텐츠의 신고도 근거로 연결할 수 있다(작성 프로필 필터는 제안).
  const ownedReports = useReports({ ownerProfileId: target.targetId }, target.targetType === 'profile');
  const actions = useTargetActions(target.targetType, target.targetId);
  // 수는 확정 API(GET /reports/summary)로 읽는다. 대상 상세(제안)의 값은 읽는 동안만 쓴다.
  const counts = useReportCounts(target.targetType, target.targetId).data ?? target;
  const snapshotIds = [...new Set((reports.data ?? []).map((r) => r.snapshotId))];
  const snapshots = useSnapshots(snapshotIds);
  const canAct = hasPermission(admin.roleCodes, 'moderation:write');
  const restricted = !!target.activeRestrictionId;
  const contentReports = (ownedReports.data ?? []).filter((r) => r.targetType !== 'profile');

  return (
    <Box maw={960}>
      <PageHeader
        back={{ to: '/reports', label: '신고 목록' }}
        title={
          <Group gap="sm" component="span">
            <TargetTypeBadge type={target.targetType} />
            {target.preview.title}
            <RestrictionBadge restricted={restricted} />
          </Group>
        }
        description={target.preview.excerpt}
        actions={
          canAct && (
            <Button
              component={Link}
              to={actionPath(target.targetType, target.targetId)}
              color={restricted ? 'green' : 'red'}
              leftSection={restricted ? <IconLockOpen size={16} /> : <IconGavel size={16} />}
            >
              {restricted ? '제한 해제 작성' : '노출 제한 작성'}
            </Button>
          )
        }
      />

      <Stack gap="lg">
        <Section title="요약">
          <SimpleGrid cols={{ base: 2, sm: 4 }}>
            <Field label="신고">{counts.reportCount}건</Field>
            <Field label="고유 신고 계정">{counts.uniqueReporterAccountCount}</Field>
            <Field label="현재 상태">
              {target.current.state === 'deleted' ? '삭제됨' : `게시 중 · v${target.current.version}`}
            </Field>
            <Field label={target.targetType === 'profile' ? '프로필' : '작성자'}>
              @{target.owner.username ?? '(알 수 없음)'}
              {target.owner.state === 'deleted' && ' (삭제됨)'}
            </Field>
          </SimpleGrid>
        </Section>

        <Section
          title={reports.data ? `연결된 신고 (${reports.data.length})` : '연결된 신고'}
          description="누르면 신고 내용을 봅니다."
        >
          {reports.isPending ? (
            <SectionLoader />
          ) : reports.isError ? (
            <QueryError error={reports.error} onRetry={() => void reports.refetch()} />
          ) : (
            <ReportTable
              reports={reports.data}
              snapshotVersion={(id) => snapshots.find((s) => s.data?.id === id)?.data?.version}
            />
          )}
        </Section>

        {target.targetType === 'profile' && (
          <Section
            title={
              ownedReports.data
                ? `이 프로필이 작성한 콘텐츠의 신고 (${contentReports.length})`
                : '이 프로필이 작성한 콘텐츠의 신고'
            }
            description="프로필 조치의 근거로 함께 연결할 수 있습니다."
          >
            {ownedReports.isPending ? (
              <SectionLoader />
            ) : contentReports.length === 0 ? (
              <Text size="sm" c="dimmed">
                없음
              </Text>
            ) : (
              <ReportTable reports={contentReports} showTarget />
            )}
          </Section>
        )}

        <Section
          title="신고 당시 증빙"
          description="신고가 접수된 콘텐츠 버전별로 고정된 내용입니다. 최신 버전부터 보여줍니다."
        >
          {snapshots.length === 0 || snapshots.some((s) => s.isPending) ? (
            <SectionLoader />
          ) : (
            <Stack gap="lg">
              {snapshots
                .map((s) => s.data!)
                .filter(Boolean)
                .sort((a, b) => Number(b.version) - Number(a.version))
                .map((snapshot) => (
                  <Box key={snapshot.id} pb="md" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
                    <SnapshotView snapshot={snapshot} />
                    <Group gap="xs" mt="xs">
                      <Text size="xs" c="dimmed">
                        증빙 보관
                      </Text>
                      {/* 증빙은 이 버전을 신고한 보존 신고 중 가장 늦은 기한까지 남는다. */}
                      <RetentionLabel
                        retainUntil={latestRetention(
                          (reports.data ?? []).filter((r) => r.snapshotId === snapshot.id).map((r) => r.retainUntil),
                        )}
                        compact
                      />
                    </Group>
                  </Box>
                ))}
            </Stack>
          )}
        </Section>

        <Section title="조치 이력">
          {actions.isPending ? (
            <SectionLoader />
          ) : actions.isError ? (
            <QueryError error={actions.error} onRetry={() => void actions.refetch()} />
          ) : (
            <ActionHistory actions={actions.data} />
          )}
        </Section>
      </Stack>
    </Box>
  );
}

function ReportTable({
  reports,
  showTarget = false,
  snapshotVersion,
}: {
  reports: AdminReportSummary[];
  showTarget?: boolean;
  snapshotVersion?: (snapshotId: string) => string | undefined;
}) {
  const navigate = useNavigate();
  return (
    <Table.ScrollContainer minWidth={520}>
      <Table verticalSpacing="xs" highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            {showTarget && <Table.Th>대상</Table.Th>}
            <Table.Th>사유</Table.Th>
            {snapshotVersion && <Table.Th>신고 당시 버전</Table.Th>}
            <Table.Th>접수</Table.Th>
            <Table.Th>보관</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {reports.map((report) => (
            <Table.Tr key={report.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/reports/${report.id}`)}>
              {showTarget && (
                <Table.Td>
                  <Group gap={6} wrap="nowrap">
                    <TargetTypeBadge type={report.targetType} />
                    <Text
                      component={Link}
                      to={targetPath(report.targetType, report.targetId)}
                      size="xs"
                      c="dimmed"
                      onClick={(e) => e.stopPropagation()}
                    >
                      대상 보기
                    </Text>
                  </Group>
                </Table.Td>
              )}
              <Table.Td>
                <ReasonBadge reason={report.reason} />
              </Table.Td>
              {snapshotVersion && (
                <Table.Td>
                  {snapshotVersion(report.snapshotId) ? `v${snapshotVersion(report.snapshotId)}` : '-'}
                </Table.Td>
              )}
              <Table.Td>{formatDateTime(report.createdAt)}</Table.Td>
              <Table.Td>
                <RetentionLabel retainUntil={report.retainUntil} compact />
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}
