import { useEffect, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Anchor, Badge, Box, Button, Checkbox, Group, List, Paper, Stack, Text, Textarea } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconAlertCircle, IconExternalLink } from '@tabler/icons-react';
import { isApiError } from '../../clients/errors';
import { PageHeader } from '../../components/PageHeader';
import { QueryError, SectionLoader, RequestId } from '../../components/QueryStates';
import { applyServerFieldErrors } from '../../components/formErrors';
import { formatDateTime } from '../../components/format';
import { useUnsavedChangesGuard } from '../../components/useUnsavedChangesGuard';
import {
  MODERATION_REASON_MAX_LENGTH,
  REPORT_TARGET_LABELS,
  REPORT_TARGET_TYPES,
  type AdminReportSummary,
  type ModerationAction,
  type ReportTargetType,
} from '../../domain/moderation';
import {
  hasUnstorableChar,
  INVALID_CHARACTER,
  INVALID_CHARACTER_MESSAGE,
  normalizeText,
  textLength,
} from '../../domain/text';
import { ReasonBadge, Section, TargetTypeBadge, targetPath } from './parts';
import {
  activeRestrictionOf,
  useCreateAction,
  useReportCounts,
  useReports,
  useSnapshot,
  useTargetActions,
} from './queries';
import { TargetTitle, previewState, useNavPreview } from './targetTitle';
import { TargetCard } from './TargetCard';

/**
 * 노출 제한·해제 작성. 대상에 적용 중인 제한이 있으면 해제, 없으면 제한을 작성한다.
 * 신고 내용 화면에서 들어오면 그 신고(reportIds)를 근거로 자동 연결한다.
 */
export function ModerationActionPage() {
  const [params] = useSearchParams();
  const type = params.get('targetType') as ReportTargetType | null;
  const targetId = params.get('targetId');
  const reportIds = (params.get('reportIds') ?? '').split(',').filter(Boolean);

  if (!type || !REPORT_TARGET_TYPES.includes(type) || !targetId) {
    return (
      <>
        <PageHeader title="조치 작성" back={{ to: '/reports', label: '신고 목록' }} />
        <Alert color="gray" icon={<IconAlertCircle />}>
          조치할 대상이 지정되지 않았습니다. 신고 내용이나 대상 화면에서 시작해 주세요.
        </Alert>
      </>
    );
  }
  return <ActionLoader type={type} targetId={targetId} initialReportIds={reportIds} />;
}

function ActionLoader({
  type,
  targetId,
  initialReportIds,
}: {
  type: ReportTargetType;
  targetId: string;
  initialReportIds: string[];
}) {
  // 대상 하나를 조회하는 API가 없어 신고 수·신고 목록·조치 이력을 조합한다.
  const navPreview = useNavPreview();
  const counts = useReportCounts(type, targetId);
  const actions = useTargetActions(type, targetId);
  const reports = useReports({ targetType: type, targetId });
  const owned = useReports({ ownerProfileId: targetId }, type === 'profile');
  const latestSnapshot = useSnapshot(navPreview === undefined ? reports.data?.[0]?.snapshotId : undefined);

  const loading = counts.isPending || actions.isPending || reports.isPending || (type === 'profile' && owned.isPending);
  const error = counts.error ?? actions.error ?? reports.error ?? (type === 'profile' ? owned.error : null);
  if (loading) return <SectionLoader />;
  if (error) {
    return (
      <>
        <PageHeader title="조치 작성" back={{ to: '/reports', label: '신고 목록' }} />
        <QueryError
          error={error}
          onRetry={() => void (counts.refetch(), actions.refetch(), reports.refetch(), owned.refetch())}
          notFoundMessage="조치할 대상을 찾을 수 없습니다."
        />
      </>
    );
  }
  const active = activeRestrictionOf(actions.data);
  const targetCard = (
    <TargetCard
      targetType={type}
      targetId={targetId}
      title={<TargetTitle type={type} id={targetId} preview={navPreview} snapshot={latestSnapshot.data} />}
      note={navPreview === undefined && latestSnapshot.data ? '가장 최근 신고 당시 내용 기준' : undefined}
      restricted={!!active}
      counts={counts.data}
      preview={navPreview}
    />
  );
  const contentReports = (owned.data ?? []).filter((r) => r.targetType !== 'profile');
  return (
    // 다른 관리자가 먼저 처리해 active가 바뀌어도 폼을 새로 만들지 않는다. 충돌 안내와 입력한 근거를 남긴 채
    // 제한/해제 모드만 최신 상태를 따른다.
    <ActionForm
      target={{ targetType: type, targetId }}
      navPreview={navPreview}
      targetCard={targetCard}
      active={active}
      targetReports={reports.data!}
      contentReports={contentReports}
      initialReportIds={initialReportIds}
    />
  );
}

const FORM_FIELDS = ['reason', 'reportIds'];

const schema = z.object({
  reason: z
    .string()
    .refine((v) => !hasUnstorableChar(v), INVALID_CHARACTER_MESSAGE)
    .refine((v) => normalizeText(v) !== '', '판단 근거를 입력해 주세요.')
    .refine(
      (v) => textLength(v) <= MODERATION_REASON_MAX_LENGTH,
      `${MODERATION_REASON_MAX_LENGTH}자 이하로 입력해 주세요.`,
    ),
  reportIds: z.array(z.string()),
});
type Values = z.infer<typeof schema>;

function ActionForm({
  target,
  navPreview,
  targetCard,
  active,
  targetReports,
  contentReports,
  initialReportIds,
}: {
  target: { targetType: ReportTargetType; targetId: string };
  navPreview: ReturnType<typeof useNavPreview>;
  targetCard: ReactNode;
  active: ModerationAction | null;
  targetReports: AdminReportSummary[];
  contentReports: AdminReportSummary[];
  initialReportIds: string[];
}) {
  const navigate = useNavigate();
  const create = useCreateAction();
  const release = !!active;
  const linkable = [...targetReports, ...contentReports];
  // 들어온 신고 중 이 대상에 연결할 수 있는 것만 미리 고른다.
  const preselected = initialReportIds.filter((id) => linkable.some((r) => r.id === id));
  const ignored = initialReportIds.filter((id) => !preselected.includes(id));

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { reason: '', reportIds: preselected },
  });
  const reason = form.watch('reason');
  const guard = useUnsavedChangesGuard(normalizeText(reason) !== '' && !create.isPending);
  useEffect(() => form.setFocus('reason'), [form]);

  const submit = form.handleSubmit((values) =>
    create.mutate(
      {
        targetType: target.targetType,
        targetId: target.targetId,
        actionType: release ? 'releaseVisibility' : 'restrictVisibility',
        reason: normalizeText(values.reason),
        reportIds: values.reportIds,
        ...(release && { reversesActionId: active.id }),
      },
      {
        onSuccess: () => {
          guard.allowNextNavigation();
          notifications.show({
            color: 'green',
            message: release ? '노출 제한을 해제했습니다.' : '노출 제한을 기록했습니다.',
          });
          // 목록에서 받은 미리보기 제목을 대상 화면에 그대로 넘긴다.
          navigate(targetPath(target.targetType, target.targetId), {
            replace: true,
            ...(navPreview !== undefined && { state: previewState(navPreview) }),
          });
        },
        onError: (error) =>
          applyServerFieldErrors(error, form.setError, {
            messages: (field, code) =>
              field === 'reportIds'
                ? '이 대상에 연결할 수 없는 신고가 있습니다.'
                : code === INVALID_CHARACTER
                  ? INVALID_CHARACTER_MESSAGE
                  : code === 'TOO_LONG'
                    ? `${MODERATION_REASON_MAX_LENGTH}자 이하로 입력해 주세요.`
                    : '판단 근거를 입력해 주세요.',
          }),
      },
    ),
  );

  const conflict = isApiError(create.error) && create.error.code === 'MODERATION_CONFLICT';
  // 폼에 없는 필드(targetType·actionType·reversesActionId)의 오류는 화면이 만든 요청 값의 문제라 일반 오류로 보여준다.
  const genericError =
    !!create.error &&
    !conflict &&
    !(isApiError(create.error) && create.error.fieldErrors.some((e) => FORM_FIELDS.includes(e.field)));
  const what =
    target.targetType === 'profile'
      ? '프로필과 이 프로필의 게시글·대표 리뷰·저장 표시 전체'
      : `이 ${REPORT_TARGET_LABELS[target.targetType]}`;

  return (
    <Box maw={880}>
      <PageHeader
        back={{ to: targetPath(target.targetType, target.targetId), label: '신고 대상' }}
        title={release ? '노출 제한 해제' : '노출 제한'}
        description={
          release ? '적용 중인 제한을 해제하고 그 근거를 기록합니다.' : '판단 근거와 참고한 신고를 함께 기록합니다.'
        }
      />
      <form onSubmit={submit} noValidate>
        <Stack gap="lg">
          {conflict && (
            <Alert color="amber" icon={<IconAlertCircle />} title="대상의 상태가 바뀌었습니다">
              다른 관리자가 먼저 처리했을 수 있습니다. 최신 상태를 다시 불러왔으니 확인한 뒤 다시 작성해 주세요.
            </Alert>
          )}
          {genericError && (
            <Alert color="red" icon={<IconAlertCircle />}>
              기록하지 못했습니다. 잠시 후 다시 시도해 주세요.
              <RequestId error={create.error} />
            </Alert>
          )}

          <Section title="대상">
            {targetCard}
            {release && (
              <Paper withBorder p="md" radius="md" bg="red.0">
                <Text size="sm" fw={500}>
                  적용 중인 제한 · {formatDateTime(active.createdAt)}
                </Text>
                <Text size="sm" mt={4} style={{ whiteSpace: 'pre-wrap' }}>
                  {active.reason}
                </Text>
                <Text size="xs" c="dimmed" mt={4}>
                  근거 신고 {active.reportIds.length}건
                </Text>
              </Paper>
            )}
          </Section>

          <Section title={release ? '해제 근거' : '판단 근거'}>
            <Textarea
              autosize
              minRows={4}
              placeholder={
                release
                  ? '예: 재검토 결과 현재 내용은 운영 기준 위반이 아님'
                  : '예: 외부 쿠폰 링크로 가입을 유도하는 광고 게시'
              }
              description={`${textLength(reason)}/${MODERATION_REASON_MAX_LENGTH}자 · 감사 기록과 조치 이력에 남습니다.`}
              {...form.register('reason')}
              error={form.formState.errors.reason?.message}
            />
            <List size="xs" c="dimmed" spacing={2}>
              {release ? (
                <>
                  <List.Item>해제 기록은 원래 제한을 가리키는 조치로 남고, 원래 제한은 종료됩니다.</List.Item>
                  <List.Item>공개 범위·팔로우 관계는 바뀌지 않고 현재 열람 조건이 적용됩니다.</List.Item>
                </>
              ) : (
                <>
                  <List.Item>
                    제한하면 다른 회원에게 {what}이(가) 숨겨집니다. 검색·피드·지도·직접 링크·첨부 이미지에 모두
                    적용됩니다.
                  </List.Item>
                  <List.Item>
                    작성자는 자신의 제한된 콘텐츠와 제한 상태를 볼 수 있습니다. 수정해도 제한은 유지됩니다.
                  </List.Item>
                  <List.Item>이미 열려 있던 이미지 링크에는 최대 5분 뒤 반영됩니다.</List.Item>
                </>
              )}
            </List>
          </Section>

          <Section
            title={release ? '근거로 연결할 신고 (선택)' : '근거 신고'}
            description={
              target.targetType === 'profile'
                ? '이 프로필의 신고와 이 프로필이 작성한 콘텐츠의 신고를 연결할 수 있습니다.'
                : '이 콘텐츠에 접수된 신고를 연결할 수 있습니다.'
            }
          >
            {ignored.length > 0 && (
              <Text size="xs" c="amber.6">
                이 대상에 연결할 수 없는 신고 {ignored.length}건은 제외했습니다.
              </Text>
            )}
            <Controller
              control={form.control}
              name="reportIds"
              render={({ field, fieldState }) => (
                <Checkbox.Group value={field.value} onChange={field.onChange} error={fieldState.error?.message}>
                  <Stack gap="md">
                    <ReportChecklist title="이 대상의 신고" reports={targetReports} preselected={preselected} />
                    {target.targetType === 'profile' && (
                      <ReportChecklist
                        title="이 프로필이 작성한 콘텐츠의 신고"
                        reports={contentReports}
                        preselected={preselected}
                        showType
                      />
                    )}
                  </Stack>
                </Checkbox.Group>
              )}
            />
          </Section>

          <Group justify="flex-end">
            <Button component={Link} to={targetPath(target.targetType, target.targetId)} variant="default">
              취소
            </Button>
            <Button type="submit" color={release ? 'green' : 'red'} loading={create.isPending}>
              {release ? '제한 해제 기록' : '노출 제한 기록'}
            </Button>
          </Group>
        </Stack>
      </form>
      {guard.confirmModal}
    </Box>
  );
}

function ReportChecklist({
  title,
  reports,
  preselected,
  showType = false,
}: {
  title: string;
  reports: AdminReportSummary[];
  preselected: string[];
  showType?: boolean;
}) {
  return (
    <Stack gap={6}>
      <Text size="sm" fw={500}>
        {title} ({reports.length})
      </Text>
      {reports.length === 0 ? (
        <Text size="xs" c="dimmed">
          없음
        </Text>
      ) : (
        reports.map((report) => (
          <Checkbox
            key={report.id}
            value={report.id}
            label={
              <Group gap="xs" wrap="wrap">
                {showType && <TargetTypeBadge type={report.targetType} />}
                <ReasonBadge reason={report.reason} />
                <Text size="sm">{formatDateTime(report.createdAt)}</Text>
                {preselected.includes(report.id) && (
                  <Badge size="xs" color="brand" variant="light">
                    이 신고에서 시작
                  </Badge>
                )}
                {/* 새 탭에서 열어 작성 중인 내용을 잃지 않게 한다. */}
                <Anchor href={`/reports/${report.id}`} target="_blank" rel="noopener" size="xs">
                  <Group gap={2} component="span">
                    신고 내용 <IconExternalLink size={12} />
                  </Group>
                </Anchor>
              </Group>
            }
          />
        ))
      )}
    </Stack>
  );
}
