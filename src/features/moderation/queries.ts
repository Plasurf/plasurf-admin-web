import { useInfiniteQuery, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useClients } from '../../clients/ClientProvider';
import type { CreateModerationActionInput, ReportListParams, ReportTargetType } from '../../domain/moderation';
import { fetchAllPages } from '../../lib/fetchAllPages';

export const moderationKeys = {
  all: ['moderation'] as const,
  targets: (params: object) => ['moderation', 'targets', params] as const,
  target: (type: ReportTargetType, id: string) => ['moderation', 'target', type, id] as const,
  reports: (params: ReportListParams) => ['moderation', 'reports', params] as const,
  report: (id: string) => ['moderation', 'report', id] as const,
  counts: (type: ReportTargetType, id: string) => ['moderation', 'counts', type, id] as const,
  snapshot: (id: string) => ['moderation', 'snapshot', id] as const,
  actions: (params: object) => ['moderation', 'actions', params] as const,
};

export function useReportTargets(params: { targetType?: ReportTargetType; restricted?: boolean }) {
  const { moderation } = useClients();
  return useInfiniteQuery({
    queryKey: moderationKeys.targets(params),
    queryFn: ({ pageParam }) => moderation.listTargets({ ...params, cursor: pageParam, limit: 20 }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** 적용 중인 제한 대상(미리보기 연결용). 개수가 적다고 보고 모두 받는다. */
export function useRestrictedTargets() {
  const { moderation } = useClients();
  return useQuery({
    queryKey: moderationKeys.targets({ restricted: true, all: true }),
    queryFn: () => fetchAllPages((p) => moderation.listTargets({ ...p, restricted: true })),
  });
}

export function useReportTarget(type: ReportTargetType, id: string) {
  const { moderation } = useClients();
  return useQuery({ queryKey: moderationKeys.target(type, id), queryFn: () => moderation.getTarget(type, id) });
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

export function useTargetActions(type: ReportTargetType, id: string) {
  const { moderation } = useClients();
  return useQuery({
    queryKey: moderationKeys.actions({ type, id }),
    queryFn: () => fetchAllPages((p) => moderation.listActions({ ...p, targetType: type, targetId: id })),
  });
}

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
    // 성공·실패(409 충돌) 모두 최신 상태를 다시 읽는다.
    onSettled: () => queryClient.invalidateQueries({ queryKey: moderationKeys.all }),
  });
}
