/** 신고·노출 제한. design/api/admin.md#신고-증빙과-노출-제한, policies/product-policy.md#신고와-관리자-조치 */

export type ReportTargetType = 'profile' | 'post' | 'review';
export const REPORT_TARGET_TYPES: readonly ReportTargetType[] = ['profile', 'post', 'review'];
export const REPORT_TARGET_LABELS: Record<ReportTargetType, string> = {
  profile: '프로필',
  post: '게시글',
  review: '대표 리뷰',
};

/** 회원 신고 API(design/api/social.md)의 사유 코드 */
export type ReportReason = 'spam' | 'harassment' | 'hate' | 'sexualContent' | 'impersonation' | 'other';
export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: '스팸 또는 광고',
  harassment: '욕설·괴롭힘',
  hate: '혐오 또는 차별',
  sexualContent: '성적인 내용',
  impersonation: '사칭',
  other: '기타',
};

export interface AdminReportSummary {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  /** 신고 당시의 소유 프로필. 프로필 신고는 대상 프로필, 게시글·리뷰 신고는 당시 작성 프로필 */
  ownerProfileIdAtReport: string;
  reason: ReportReason;
  createdAt: string;
  snapshotId: string;
  /** 실제 파기 예정 시각: 접수 후 90일과 연결된 조치 기한 중 가장 늦은 시각. 적용 중인 제한의 근거면 null */
  retainUntil: string | null;
}

export interface AdminReportDetail extends AdminReportSummary {
  reporterProfileId: string;
  targetVersion: string;
  description: string | null;
  actionIds: string[];
}

export interface ReportSummaryCounts {
  targetType: ReportTargetType;
  targetId: string;
  reportCount: number;
  uniqueReporterAccountCount: number;
}

export type SnapshotContent =
  | { username: string; nickname: string | null; bio: string | null }
  | { placeId: string; text: string | null }
  | { placeId: string; rating: number | null; text: string | null };

export interface ReportSnapshot {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  version: string;
  capturedAt: string;
  content: SnapshotContent;
  /**
   * 신고 당시 표시 순서의 증빙 사진. url은 어댑터가 만든 이미지 주소로, 화면은 img src로 그대로 쓴다.
   * API 응답의 accessPath(/report-snapshots/{snapshotId}/photos/{photoId})는 상대 경로라서,
   * HTTP 어댑터가 관리 API 기본 주소(/api/v1 포함) 뒤에 붙여 url을 만든다. 그 주소는 302로 최대 2분 서명 URL에 연결된다.
   * (design/api/admin.md#신고-증빙-조회)
   */
  photos: { id: string; url: string }[];
}

export type ModerationActionType = 'restrictVisibility' | 'releaseVisibility';

export interface ModerationAction {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  actionType: ModerationActionType;
  reason: string;
  reportIds: string[];
  reversesActionId: string | null;
  createdAt: string;
  endedAt: string | null;
  active: boolean;
  /** 제한 종료 후 90일. 활성 제한은 null, 해제 기록은 원래 제한과 같다. */
  retainUntil: string | null;
  /** activeOnly=true 조회에서만 온다: 조회 시점의 대상 미리보기 */
  targetPreview?: TargetPreview;
}

export interface CreateModerationActionInput {
  targetType: ReportTargetType;
  targetId: string;
  actionType: ModerationActionType;
  reason: string;
  reportIds?: string[];
  reversesActionId?: string;
}

/** 판단 근거 길이: 앞뒤 공백 제거·NFC 정규화 후 1~1,000 코드 포인트 (확정) */
export const MODERATION_REASON_MAX_LENGTH = 1000;

// ---- 대상별 신고 목록 (GET /report-targets) ----

export interface TargetPreviewPlace {
  id: string;
  name: string;
}

/**
 * 조회 시점의 대상 정보(신고 당시 내용은 증빙으로 본다). 응답 행의 targetType에 맞는 형태다.
 * 원본이 삭제됐거나 구성할 수 없으면 null.
 */
export type TargetPreview =
  | { username: string; nickname: string | null }
  | { place: TargetPreviewPlace }
  | { place: TargetPreviewPlace; rating: number | null }
  | null;

/** GET /report-targets 항목: 대상별 신고 수 집계와 최근 신고 시각·활성 제한·현재 미리보기·가장 이른 파기 예정 */
export interface ReportTargetSummary extends ReportSummaryCounts {
  latestReportedAt: string;
  /** 대상에 직접 적용 중인 제한 ID */
  activeRestrictionId: string | null;
  targetPreview: TargetPreview;
  /** 보관 중인 신고 중 날짜가 정해진 retainUntil의 최솟값 */
  nextPurgeAt: string | null;
}

/** GET /reports 조건. 결과는 접수 시각 → ID 내림차순 */
export interface ReportListParams {
  targetType?: ReportTargetType;
  targetId?: string;
  /** 신고 당시 소유 프로필로 거른다: 그 프로필 자체와 그 프로필이 작성한 게시글·대표 리뷰의 신고 (확정) */
  ownerProfileId?: string;
}

/** 근거로 연결할 수 있는 신고인지 (정책: 관리자 조치와 근거) */
export function canLinkReport(
  target: { targetType: ReportTargetType; targetId: string },
  report: Pick<AdminReportSummary, 'targetType' | 'targetId' | 'ownerProfileIdAtReport'>,
): boolean {
  if (report.targetType === target.targetType && report.targetId === target.targetId) return true;
  // 프로필 조치에는 그 프로필이 작성한 콘텐츠의 신고도 연결할 수 있다.
  return target.targetType === 'profile' && report.ownerProfileIdAtReport === target.targetId;
}

/** 화면에 보여줄 짧은 ID. UUID의 뒤 8자리(가장 구분되는 부분)를 쓴다. */
export function shortId(id: string): string {
  return id.length > 8 ? id.slice(-8) : id;
}

/** GET /dashboard/summary: 관리자 홈 운영 집계 */
export interface DashboardSummary {
  /** 보관 신고가 있고 직접 적용 중인 제한이 없는 대상 수(GET /report-targets?restricted=false와 같은 범위) */
  unrestrictedReportTargetCount: number;
  /** 적용 중인 제한 수(근거 신고가 없는 제한 포함) */
  activeRestrictionCount: number;
  temporarilyClosedPlaceCount: number;
}
