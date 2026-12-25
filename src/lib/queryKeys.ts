import type { PlaceSearchParams } from '../domain/place';
import type { ReportListParams, ReportTargetType } from '../domain/moderation';

/**
 * 쿼리 키를 한곳에 둔다. 한 기능의 변경이 다른 기능의 캐시를 무효화할 때(장소 저장 → 분류 사용 수·홈 숫자 등)
 * 기능끼리 서로의 쿼리 모듈을 가져다 쓰지 않아도 된다.
 */
export const adminKeys = {
  all: ['admins'] as const,
  list: ['admins', 'list'] as const,
  detail: (adminId: string) => ['admins', 'detail', adminId] as const,
  roleHistory: (adminId: string) => ['admins', 'roleHistory', adminId] as const,
};

export const placeKeys = {
  all: ['places'] as const,
  searches: ['places', 'search'] as const,
  search: (params: PlaceSearchParams) => ['places', 'search', params] as const,
  detail: (placeId: string) => ['places', 'detail', placeId] as const,
};

export const taxonomyKeys = {
  all: ['taxonomy'] as const,
  categories: ['taxonomy', 'categories'] as const,
  labels: ['taxonomy', 'labels'] as const,
};

export const moderationKeys = {
  all: ['moderation'] as const,
  targets: (params: { targetType?: ReportTargetType; restricted?: boolean; limit?: number }) =>
    ['moderation', 'targets', params] as const,
  reports: (params: ReportListParams) => ['moderation', 'reports', params] as const,
  report: (id: string) => ['moderation', 'report', id] as const,
  counts: (type: ReportTargetType, id: string) => ['moderation', 'counts', type, id] as const,
  snapshot: (id: string) => ['moderation', 'snapshot', id] as const,
  actions: (params: { type: ReportTargetType; id: string } | { activeOnly: true; targetType?: ReportTargetType }) =>
    ['moderation', 'actions', params] as const,
};

/** 홈 요약(신고·제한·휴업 장소 수)과 최근 신고 대상. 조치·장소 저장 때 함께 무효화한다. */
export const homeKeys = {
  all: ['home'] as const,
  summary: ['home', 'summary'] as const,
  recentTargets: ['home', 'recentTargets'] as const,
};
