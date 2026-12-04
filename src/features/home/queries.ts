import { useQuery } from '@tanstack/react-query';
import { useClients } from '../../clients/ClientProvider';
import { fetchAllPages } from '../../lib/fetchAllPages';

/**
 * 홈 요약 값. 목록 API에 전체 개수가 없어 페이지를 모두 받아 센다(제안: 요약 API 또는 totalCount).
 * 권한이 없으면 요청하지 않는다.
 */
export function useUnrestrictedTargetCount(enabled: boolean) {
  const { moderation } = useClients();
  return useQuery({
    queryKey: ['home', 'unrestrictedTargets'],
    queryFn: async () => (await fetchAllPages((p) => moderation.listTargets({ ...p, restricted: false }))).length,
    enabled,
  });
}

export function useActiveRestrictionCount(enabled: boolean) {
  const { moderation } = useClients();
  return useQuery({
    queryKey: ['home', 'activeRestrictions'],
    queryFn: async () => (await fetchAllPages((p) => moderation.listActions({ ...p, activeOnly: true }))).length,
    enabled,
  });
}

export function useRecentReportTargets(enabled: boolean) {
  const { moderation } = useClients();
  return useQuery({
    queryKey: ['home', 'recentTargets'],
    queryFn: async () => (await moderation.listTargets({ limit: 5 })).items,
    enabled,
  });
}

export function useTemporarilyClosedPlaceCount(enabled: boolean) {
  const { places } = useClients();
  return useQuery({
    queryKey: ['home', 'temporarilyClosedPlaces'],
    queryFn: async () =>
      (await fetchAllPages((p) => places.search({ ...p, businessStatus: 'temporarilyClosed' }))).length,
    enabled,
  });
}
