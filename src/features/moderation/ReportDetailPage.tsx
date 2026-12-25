import { Link, useParams } from 'react-router';
import { Box, Button, SimpleGrid, Stack, Text } from '@mantine/core';
import { IconGavel } from '@tabler/icons-react';
import { PageHeader } from '../../components/PageHeader';
import { QueryError, SectionLoader } from '../../components/QueryStates';
import { formatDateTime } from '../../components/format';
import { hasPermission } from '../../domain/permissions';
import { shortId } from '../../domain/moderation';
import { useCurrentSession } from '../auth/session';
import { ActionHistory, Field, ReasonBadge, Section, SnapshotView, actionPath } from './parts';
import { activeRestrictionOf, useReport, useReportCounts, useSnapshot, useTargetActions } from './queries';
import { TargetTitle } from './targetTitle';
import { RetentionLabel } from './Retention';
import { TargetCard } from './TargetCard';

/** 신고 내용: 한 접수의 사유·설명과 신고 당시 증빙, 이 신고를 근거로 한 조치 */
export function ReportDetailPage() {
  const { reportId = '' } = useParams();
  const report = useReport(reportId);
  if (report.isPending) return <SectionLoader />;
  if (report.isError) {
    return (
      <>
        <PageHeader title="신고 내용" back={{ to: '/reports', label: '신고 목록' }} />
        <QueryError
          error={report.error}
          onRetry={() => void report.refetch()}
          notFoundMessage="신고를 찾을 수 없습니다. 보관 기한이 지나 파기됐을 수 있습니다."
        />
      </>
    );
  }
  return <ReportDetail report={report.data} />;
}

function ReportDetail({ report }: { report: NonNullable<ReturnType<typeof useReport>['data']> }) {
  const { admin } = useCurrentSession();
  const counts = useReportCounts(report.targetType, report.targetId);
  const snapshot = useSnapshot(report.snapshotId);
  const actions = useTargetActions(report.targetType, report.targetId);
  // 게시글·리뷰 신고는 작성자 프로필 제한의 근거로도 연결될 수 있어, 신고 당시 소유 프로필의 조치도 함께 읽는다.
  const viaOwner = report.targetType !== 'profile';
  const ownerActions = useTargetActions('profile', report.ownerProfileIdAtReport, viaOwner);
  const actionsPending = actions.isPending || (viaOwner && ownerActions.isPending);
  const actionsError = actions.error ?? (viaOwner ? ownerActions.error : null);
  const linkedActions = [...(actions.data ?? []), ...(viaOwner ? (ownerActions.data ?? []) : [])]
    .filter((a) => report.actionIds.includes(a.id))
    // 서버 시각은 소수 자릿수가 일정하지 않아 시각으로 비교한다.
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const canAct = hasPermission(admin.roleCodes, 'moderation:write');

  return (
    <Box maw={880}>
      <PageHeader
        back={{ to: '/reports', label: '신고 목록' }}
        title="신고 내용"
        description={
          <Text span size="xs" ff="monospace" c="dimmed">
            {report.id}
          </Text>
        }
        actions={
          canAct && (
            <Button
              component={Link}
              to={actionPath(report.targetType, report.targetId, [report.id])}
              leftSection={<IconGavel size={16} />}
            >
              이 신고로 조치 작성
            </Button>
          )
        }
      />
      <Stack gap="lg">
        <Section title="신고 대상">
          {/* 대상 하나를 조회하는 API가 없어 제목은 이 신고의 증빙(신고 당시 내용)으로 만든다. */}
          <TargetCard
            targetType={report.targetType}
            targetId={report.targetId}
            title={<TargetTitle type={report.targetType} id={report.targetId} snapshot={snapshot.data} />}
            note={`신고 당시 v${report.targetVersion} 기준`}
            restricted={!!activeRestrictionOf(actions.data)}
            counts={counts.data}
          />
        </Section>

        <Section title="신고">
          <SimpleGrid cols={{ base: 1, sm: 4 }}>
            <Field label="사유">
              <ReasonBadge reason={report.reason} />
            </Field>
            <Field label="접수">{formatDateTime(report.createdAt)}</Field>
            <Field label="신고 당시 버전">v{report.targetVersion}</Field>
            <Field label="신고한 프로필">
              <Text span size="sm" ff="monospace">
                {shortId(report.reporterProfileId)}
              </Text>
            </Field>
          </SimpleGrid>
          <Field label="보관 기한">
            <RetentionLabel retainUntil={report.retainUntil} />
            <Text size="xs" c="dimmed" mt={2}>
              접수 후 90일 보관합니다. 조치의 근거로 연결되면 그 조치 기록의 보관 기한까지 늘어납니다.
            </Text>
          </Field>
          <Field label="추가 설명">
            {report.description ? (
              <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                {report.description}
              </Text>
            ) : (
              <Text size="sm" c="dimmed">
                (없음)
              </Text>
            )}
          </Field>
        </Section>

        <Section
          title="신고 당시 증빙"
          description="신고자가 확인한 버전의 고정된 내용입니다. 현재 콘텐츠가 바뀌거나 삭제돼도 보관 기한 안에서는 그대로 볼 수 있습니다."
        >
          {snapshot.isPending ? (
            <SectionLoader />
          ) : snapshot.isError ? (
            <QueryError error={snapshot.error} onRetry={() => void snapshot.refetch()} />
          ) : (
            <SnapshotView snapshot={snapshot.data} />
          )}
        </Section>

        <Section title="이 신고를 근거로 한 조치">
          {actionsError ? (
            <QueryError
              error={actionsError}
              onRetry={() => void (actions.refetch(), viaOwner && ownerActions.refetch())}
            />
          ) : actionsPending ? (
            <SectionLoader />
          ) : linkedActions.length === 0 ? (
            <Text size="sm" c="dimmed">
              아직 이 신고를 근거로 한 조치가 없습니다.
            </Text>
          ) : (
            <ActionHistory
              actions={linkedActions}
              currentTarget={{ targetType: report.targetType, targetId: report.targetId }}
            />
          )}
        </Section>
      </Stack>
    </Box>
  );
}
