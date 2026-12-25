import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Badge, Box, Group, Image, Paper, SimpleGrid, Stack, Text, Timeline, Title } from '@mantine/core';
import { IconLock, IconLockOpen } from '@tabler/icons-react';
import { formatDate, formatDateTime } from '../../components/format';
import { PlaceName } from './PlaceName';
import {
  REPORT_REASON_LABELS,
  REPORT_TARGET_LABELS,
  type ModerationAction,
  type ReportReason,
  type ReportSnapshot,
  type ReportTargetType,
} from '../../domain/moderation';

export function ReasonBadge({ reason }: { reason: ReportReason }) {
  return (
    <Badge variant="light" color="gray" size="sm">
      {REPORT_REASON_LABELS[reason]}
    </Badge>
  );
}

export function TargetTypeBadge({ type }: { type: ReportTargetType }) {
  return (
    <Badge variant="outline" color="gray" size="sm">
      {REPORT_TARGET_LABELS[type]}
    </Badge>
  );
}

export function RestrictionBadge({ restricted }: { restricted: boolean }) {
  return restricted ? (
    <Badge color="red" variant="light" size="sm" leftSection={<IconLock size={11} />}>
      노출 제한 중
    </Badge>
  ) : (
    <Badge color="gray" variant="light" size="sm">
      제한 없음
    </Badge>
  );
}

export function targetPath(type: ReportTargetType, id: string) {
  return `/reports/targets/${type}/${id}`;
}

export function actionPath(type: ReportTargetType, id: string, reportIds: string[] = []) {
  const params = new URLSearchParams({ targetType: type, targetId: id });
  if (reportIds.length) params.set('reportIds', reportIds.join(','));
  return `/reports/actions/new?${params.toString()}`;
}

export function Section({
  title,
  description,
  action,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Paper withBorder radius="md" p="lg">
      <Stack gap="md">
        <Group justify="space-between" align="flex-start" gap="sm">
          <Stack gap={2}>
            <Title order={2} size="h5">
              {title}
            </Title>
            {description && (
              <Text size="sm" c="dimmed">
                {description}
              </Text>
            )}
          </Stack>
          {action}
        </Group>
        {children}
      </Stack>
    </Paper>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Box fz="sm">{children}</Box>
    </Stack>
  );
}

/** 신고 당시의 고정된 내용. 현재 콘텐츠가 바뀌거나 삭제돼도 그대로다. */
export function SnapshotView({ snapshot }: { snapshot: ReportSnapshot }) {
  const c = snapshot.content as Record<string, string | number | null>;
  const empty = (
    <Text span c="dimmed">
      (없음)
    </Text>
  );
  return (
    <Stack gap="sm">
      <Text size="xs" c="dimmed">
        버전 v{snapshot.version} · {formatDateTime(snapshot.capturedAt)} 저장
      </Text>
      {snapshot.targetType === 'profile' ? (
        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          <Field label="사용자명">{c.username ? `@${c.username}` : empty}</Field>
          <Field label="닉네임">{c.nickname ?? empty}</Field>
          <Field label="소개">{c.bio ?? empty}</Field>
        </SimpleGrid>
      ) : (
        <Stack gap="xs">
          <Group gap="lg">
            <Field label="장소">{c.placeId ? <PlaceName placeId={String(c.placeId)} /> : empty}</Field>
            {snapshot.targetType === 'review' && (
              <Field label="별점">{c.rating != null ? `★ ${c.rating}` : empty}</Field>
            )}
          </Group>
          <Field label="본문">
            <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
              {c.text ?? empty}
            </Text>
          </Field>
        </Stack>
      )}
      {snapshot.photos.length > 0 && (
        <SimpleGrid cols={{ base: 3, sm: 5 }} spacing="xs">
          {snapshot.photos.map((photo, index) => (
            <Image key={photo.id} src={photo.url} alt={`증빙 사진 ${index + 1}`} radius="sm" />
          ))}
        </SimpleGrid>
      )}
    </Stack>
  );
}

/** 조치 이력. 최신 조치부터 */
export function ActionHistory({
  actions,
  currentTarget,
}: {
  actions: ModerationAction[];
  /** 지정하면 이 대상이 아닌 대상(예: 게시글 신고를 근거로 건 작성자 프로필 제한)의 조치에 대상 배지와 링크를 단다. */
  currentTarget?: { targetType: ReportTargetType; targetId: string };
}) {
  if (actions.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        조치 기록이 없습니다.
      </Text>
    );
  }
  return (
    <Timeline bulletSize={22} lineWidth={2}>
      {actions.map((action) => {
        const restrict = action.actionType === 'restrictVisibility';
        return (
          <Timeline.Item
            key={action.id}
            color={restrict ? 'red' : 'green'}
            bullet={restrict ? <IconLock size={12} /> : <IconLockOpen size={12} />}
            title={
              <Group gap="xs">
                <Text size="sm" fw={500}>
                  {restrict ? '노출 제한' : '제한 해제'}
                </Text>
                {action.active && (
                  <Badge color="red" size="xs">
                    적용 중
                  </Badge>
                )}
                {restrict && action.endedAt && (
                  <Badge color="gray" size="xs" variant="light">
                    {formatDateTime(action.endedAt)} 종료
                  </Badge>
                )}
                {currentTarget &&
                  (action.targetType !== currentTarget.targetType || action.targetId !== currentTarget.targetId) && (
                    <Badge
                      component={Link}
                      to={targetPath(action.targetType, action.targetId)}
                      color="gray"
                      size="xs"
                      variant="outline"
                      style={{ cursor: 'pointer' }}
                    >
                      {REPORT_TARGET_LABELS[action.targetType]} 조치
                    </Badge>
                  )}
              </Group>
            }
          >
            <Text size="sm" mt={4} style={{ whiteSpace: 'pre-wrap' }}>
              {action.reason}
            </Text>
            <Text size="xs" c="dimmed" mt={4}>
              {formatDateTime(action.createdAt)}
              {action.reportIds.length > 0 && ` · 근거 신고 ${action.reportIds.length}건`}
              {action.retainUntil && ` · 기록은 ${formatDate(action.retainUntil)}까지 보관`}
            </Text>
            {action.reportIds.length > 0 && (
              <Group gap={4} mt={4}>
                {action.reportIds.map((id, index) => (
                  <Badge
                    key={id}
                    component={Link}
                    to={`/reports/${id}`}
                    size="xs"
                    variant="outline"
                    style={{ cursor: 'pointer' }}
                  >
                    신고 {index + 1}
                  </Badge>
                ))}
              </Group>
            )}
          </Timeline.Item>
        );
      })}
    </Timeline>
  );
}
