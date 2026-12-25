import { useInfiniteQuery, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useClients } from '../../clients/ClientProvider';
import type {
  AdminReportSummary,
  CreateModerationActionInput,
  ModerationAction,
  ReportSummaryCounts,
  ReportListParams,
  ReportTargetType,
} from '../../domain/moderation';
import { fetchAllPages } from '../../lib/fetchAllPages';
import { homeKeys, moderationKeys } from '../../lib/queryKeys';

export function useReportTargets(params: { targetType?: ReportTargetType; restricted?: boolean }) {
  const { moderation } = useClients();
  return useInfiniteQuery({
    queryKey: moderationKeys.targets(params),
    queryFn: ({ pageParam }) => moderation.listTargets({ ...params, cursor: pageParam, limit: 20 }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** GET /reports/summary (확정): 대상의 신고 수와 계정 단위 고유 신고자 수 */
export function useReportCounts(type: ReportTargetType, id: string) {
  const { moderation } = useClients();
  return useQuery({ queryKey: moderationKeys.counts(type, id), queryFn: () => moderation.getReportCounts(type, id) });
}

export function useReports(params: ReportListParams, enabled = true) {
  const { moderation } = useClients();
  return useQuery({
    queryKey: moderationKeys.reports(params),
    queryFn: () => fetchAllPages((p) => moderation.listReports({ ...params, ...p })),
    enabled,
  });
}

export function useReport(id: string) {
  const { moderation } = useClients();
  return useQuery({ queryKey: moderationKeys.report(id), queryFn: () => moderation.getReport(id) });
}

export function useSnapshot(id: string | undefined) {
  const { moderation } = useClients();
  return useQuery({
    queryKey: moderationKeys.snapshot(id ?? ''),
    queryFn: () => moderation.getSnapshot(id!),
    enabled: !!id,
    staleTime: Infinity, // 증빙은 제자리에서 바뀌지 않는다.
  });
}

export function useSnapshots(ids: string[]) {
  const { moderation } = useClients();
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: moderationKeys.snapshot(id),
      queryFn: () => moderation.getSnapshot(id),
      staleTime: Infinity,
    })),
  });
}

export function useTargetActions(type: ReportTargetType, id: string, enabled = true) {
  const { moderation } = useClients();
  return useQuery({
    queryKey: moderationKeys.actions({ type, id }),
    queryFn: () => fetchAllPages((p) => moderation.listActions({ ...p, targetType: type, targetId: id })),
    enabled,
  });
}

export type TargetOverview =
  | { status: 'pending' }
  | { status: 'error'; error: Error; retry: () => void }
  | {
      status: 'ready';
      counts: ReportSummaryCounts;
      /** 이 대상에 접수된 신고 */
      reports: AdminReportSummary[];
      /** 프로필이면 그 프로필이 작성한 게시글·리뷰의 신고(프로필 조치의 근거로 연결할 수 있다). 그 밖에는 빈 배열 */
      contentReports: AdminReportSummary[];
      actions: ModerationAction[];
      active: ModerationAction | null;
    };

/**
 * 신고 대상 하나의 현황. 대상 하나를 조회하는 API가 없어 신고 수·신고 목록·작성 콘텐츠 신고(프로필)·조치 이력을
 * 조합한다. 신고 대상 화면과 조치 작성 화면이 같이 쓴다.
 * 이미 받은 데이터가 있으면 백그라운드 재조회가 실패해도 ready를 유지한다.
 */
export function useTargetOverview(type: ReportTargetType, id: string): TargetOverview {
  const isProfile = type === 'profile';
  const counts = useReportCounts(type, id);
  const reports = useReports({ targetType: type, targetId: id });
  const owned = useReports({ ownerProfileId: id }, isProfile);
  const actions = useTargetActions(type, id);

  const required = [counts, reports, actions, ...(isProfile ? [owned] : [])];
  const failed = required.filter((q) => q.isError && q.data === undefined);
  if (failed.length > 0) {
    return { status: 'error', error: failed[0]!.error!, retry: () => failed.forEach((q) => void q.refetch()) };
  }
  if (!counts.data || !reports.data || !actions.data || (isProfile && !owned.data)) return { status: 'pending' };
  return {
    status: 'ready',
    counts: counts.data,
    reports: reports.data,
    contentReports: (owned.data ?? []).filter((r) => r.targetType !== 'profile'),
    actions: actions.data,
    active: activeRestrictionOf(actions.data),
  };
}

/** 대상의 활성 제한(조치 이력의 active 항목) */
export function activeRestrictionOf(actions: ModerationAction[] | undefined): ModerationAction | null {
  return actions?.find((a) => a.active) ?? null;
}

/** GET /moderation-actions?activeOnly=true: 각 행에 대상 미리보기(targetPreview)가 온다. */
export function useActiveRestrictions(targetType?: ReportTargetType) {
  const { moderation } = useClients();
  return useQuery({
    queryKey: moderationKeys.actions({ activeOnly: true, targetType }),
    queryFn: () => fetchAllPages((p) => moderation.listActions({ ...p, activeOnly: true, targetType })),
  });
}

export function useCreateAction() {
  const { moderation } = useClients();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateModerationActionInput) => moderation.createAction(input),
    // 성공·실패(409 충돌) 모두 최신 상태를 다시 읽는다. 홈의 신고·제한 수도 바뀐다.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: moderationKeys.all }),
        queryClient.invalidateQueries({ queryKey: homeKeys.all }),
      ]),
  });
}
