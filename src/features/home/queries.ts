import { useQuery } from '@tanstack/react-query';
import { useClients } from '../../clients/ClientProvider';
import type { DashboardSummary } from '../../domain/moderation';
import { homeKeys } from '../../lib/queryKeys';

/**
 * 홈 요약 숫자. GET /dashboard/summary 한 번으로 받고 화면마다 필요한 값만 고른다.
 * 요약 API는 SUPERADMIN 전용이라 권한이 없으면 요청하지 않는다.
 */
function useDashboardSummary<T>(enabled: boolean, select: (summary: DashboardSummary) => T) {
  const { dashboard } = useClients();
  return useQuery({ queryKey: homeKeys.summary, queryFn: () => dashboard.getSummary(), enabled, select });
}

export function useUnrestrictedTargetCount(enabled: boolean) {
  return useDashboardSummary(enabled, (s) => s.unrestrictedReportTargetCount);
}

export function useActiveRestrictionCount(enabled: boolean) {
  return useDashboardSummary(enabled, (s) => s.activeRestrictionCount);
}

export function useTemporarilyClosedPlaceCount(enabled: boolean) {
  return useDashboardSummary(enabled, (s) => s.temporarilyClosedPlaceCount);
}

/** 최근 신고 대상: GET /report-targets 첫 페이지(최근 신고 순) */
export function useRecentReportTargets(enabled: boolean) {
  const { moderation } = useClients();
  return useQuery({
    queryKey: homeKeys.recentTargets,
    queryFn: async () => (await moderation.listTargets({ limit: 5 })).items,
    enabled,
  });
}
