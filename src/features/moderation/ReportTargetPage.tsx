import { Link, useNavigate, useParams } from 'react-router';
import { Alert, Box, Button, Group, SimpleGrid, Stack, Table, Text } from '@mantine/core';
import { IconAlertCircle, IconGavel, IconLockOpen } from '@tabler/icons-react';
import { PageHeader } from '../../components/PageHeader';
import { QueryError, SectionLoader } from '../../components/QueryStates';
import { formatDateTime } from '../../components/format';
import { hasPermission } from '../../domain/permissions';
import { REPORT_TARGET_TYPES, type AdminReportSummary, type ReportTargetType } from '../../domain/moderation';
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
import { activeRestrictionOf, useReportCounts, useReports, useSnapshots, useTargetActions } from './queries';
import { TargetTitle, previewState, useNavPreview } from './targetTitle';
import { RetentionLabel } from './Retention';

/**
 * 신고 대상: 연결된 신고, 버전별 증빙, 조치 이력. 여기서 조치를 작성한다.
 * 대상 하나를 조회하는 API가 없어 확정 API(신고 수·신고 목록·증빙·조치 이력)를 조합한다.
 * 대상의 현재 상태·버전·작성자는 조회할 수 없어 보여주지 않는다.
 */
export function ReportTargetPage() {
  const { targetType = '', targetId = '' } = useParams();
  if (!REPORT_TARGET_TYPES.includes(targetType as ReportTargetType)) {
    return (
      <>
        <PageHeader title="신고 대상" back={{ to: '/reports', label: '신고 목록' }} />
        <Alert color="gray" icon={<IconAlertCircle />}>
          잘못된 신고 대상 주소입니다. 신고 목록에서 대상을 골라 주세요.
        </Alert>
      </>
    );
  }
  const type = targetType as ReportTargetType;
  return <TargetDetail key={`${type}:${targetId}`} type={type} id={targetId} />;
}

function TargetDetail({ type, id }: { type: ReportTargetType; id: string }) {
  const { admin } = useCurrentSession();
  const navPreview = useNavPreview();
  const counts = useReportCounts(type, id);
  const reports = useReports({ targetType: type, targetId: id });
  // 프로필 조치에는 그 프로필이 작성한 콘텐츠의 신고도 근거로 연결할 수 있다.
  const ownedReports = useReports({ ownerProfileId: id }, type === 'profile');
  const actions = useTargetActions(type, id);
  const snapshotIds = [...new Set((reports.data ?? []).map((r) => r.snapshotId))];
  const snapshots = useSnapshots(snapshotIds);
  const canAct = hasPermission(admin.roleCodes, 'moderation:write');
  const restricted = !!activeRestrictionOf(actions.data);
  const contentReports = (ownedReports.data ?? []).filter((r) => r.targetType !== 'profile');
  // 목록에서 넘겨받은 미리보기가 없으면 가장 최근 신고의 증빙(신고 당시 내용)으로 제목을 만든다.
  const latestSnapshot = snapshots.find((q) => q.data?.id === reports.data?.[0]?.snapshotId)?.data;

  const back = { to: '/reports', label: '신고 목록' };
  // 조치 이력도 대상이 있는지 판단하는 데 쓰므로, 실패하면 "찾을 수 없음" 대신 오류를 보여준다.
  if (counts.isError || reports.isError || actions.isError) {
    return (
      <>
        <PageHeader title="신고 대상" back={back} />
        <QueryError
          error={counts.error ?? reports.error ?? actions.error}
          onRetry={() => void (counts.refetch(), reports.refetch(), actions.refetch())}
        />
      </>
    );
  }
  if (counts.isPending || reports.isPending || actions.isPending) return <SectionLoader />;
  if (counts.data.reportCount === 0 && (actions.data ?? []).length === 0) {
    return (
      <>
        <PageHeader title="신고 대상" back={back} />
        <Alert color="gray" icon={<IconAlertCircle />}>
          보관 중인 신고나 조치가 있는 대상을 찾을 수 없습니다.
        </Alert>
      </>
    );
  }

  return (
    <Box maw={960}>
      <PageHeader
        back={back}
        title={
          <Group gap="sm" component="span">
            <TargetTypeBadge type={type} />
            <TargetTitle type={type} id={id} preview={navPreview} snapshot={latestSnapshot} />
            <RestrictionBadge restricted={restricted} />
          </Group>
        }
        description={
          navPreview === undefined && latestSnapshot ? '제목은 가장 최근 신고 당시 내용 기준입니다.' : undefined
        }
        actions={
          canAct && (
            <Button
              component={Link}
              to={actionPath(type, id)}
              state={navPreview !== undefined ? previewState(navPreview) : undefined}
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
            <Field label="신고">{counts.data.reportCount}건</Field>
            <Field label="고유 신고 계정">{counts.data.uniqueReporterAccountCount}</Field>
            <Field label="최근 신고">{reports.data[0] ? formatDateTime(reports.data[0].createdAt) : '-'}</Field>
            <Field label="노출 제한">{restricted ? '적용 중' : '없음'}</Field>
          </SimpleGrid>
        </Section>

        <Section title={`연결된 신고 (${reports.data.length})`} description="누르면 신고 내용을 봅니다.">
          <ReportTable
            reports={reports.data}
            snapshotVersion={(snapshotId) => snapshots.find((s) => s.data?.id === snapshotId)?.data?.version}
          />
        </Section>

        {type === 'profile' && (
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
          {snapshotIds.length === 0 ? (
            // 근거 신고 없이 건 제한이나, 신고가 모두 보관 기한을 넘긴 대상
            <Text size="sm" c="dimmed">
              보관 중인 신고가 없어 볼 수 있는 증빙이 없습니다.
            </Text>
          ) : snapshots.some((s) => s.isError) ? (
            <QueryError
              error={snapshots.find((s) => s.isError)!.error}
              onRetry={() => snapshots.filter((s) => s.isError).forEach((s) => void s.refetch())}
            />
          ) : snapshots.some((s) => s.isPending) ? (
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
          <ActionHistory actions={actions.data} />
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
