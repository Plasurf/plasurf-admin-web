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
  /** 제안: 실제 파기 예정 시각(접수 후 90일 + 연결된 조치의 기한). 적용 중인 제한의 근거면 null */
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
  | { username: string | null; nickname: string | null; bio: string | null }
  | { placeId: string | null; text: string | null }
  | { placeId: string | null; rating: number | null; text: string | null };

export interface ReportSnapshot {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  version: string;
  capturedAt: string;
  content: SnapshotContent;
  /** accessPath는 관리자 API 경로(302 → 최대 2분 서명 URL). 화면은 img src로 그대로 쓴다. */
  photos: { id: string; accessPath: string }[];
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
  /** 제안: 조치 기록의 보관 기한. 적용 중인 제한은 null, 해제 기록은 해제한 제한과 같다. */
  retainUntil: string | null;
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

// ---- 제안 API: 대상 단위 신고 목록 (초안에 없음) ----

/** 화면에 대상을 알아볼 수 있게 보여줄 최신 스냅샷 요약 */
export interface ReportTargetPreview {
  title: string;
  excerpt: string | null;
}

/** GET /report-targets (제안) */
export interface ReportTargetSummary {
  targetType: ReportTargetType;
  targetId: string;
  /** 대상의 소유 프로필(게시글·리뷰는 작성자, 프로필은 자기 자신) */
  ownerProfileId: string;
  preview: ReportTargetPreview;
  reportCount: number;
  uniqueReporterAccountCount: number;
  latestReportedAt: string;
  /** 현재 적용 중인 노출 제한 ID */
  activeRestrictionId: string | null;
  /** 제안: 이 대상의 신고 중 가장 먼저 파기될 시각. 모두 적용 중인 제한의 근거면 null */
  nextPurgeAt: string | null;
}

/** GET /report-targets/{targetType}/{targetId} (제안): 대상의 현재 상태까지 */
export interface ReportTargetDetail extends ReportTargetSummary {
  current: { state: 'active' | 'deleted'; version: string | null };
  owner: { profileId: string; username: string | null; nickname: string | null; state: 'active' | 'deleted' };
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
