import type {
  AdminReportDetail,
  AdminReportSummary,
  CreateModerationActionInput,
  ModerationAction,
  ReportListParams,
  ReportSnapshot,
  ReportSummaryCounts,
  ReportTargetDetail,
  ReportTargetSummary,
  ReportTargetType,
} from '../../domain/moderation';
import type { Page, PageParams } from './common';

/** 신고 증빙과 노출 제한. design/api/admin.md#신고-증빙과-노출-제한 */
export interface ModerationClient {
  /** 제안: 대상 단위 신고 목록. 최근 신고 순 */
  listTargets(
    params?: PageParams & { targetType?: ReportTargetType; restricted?: boolean },
  ): Promise<Page<ReportTargetSummary>>;
  /** 제안: 대상 하나의 요약과 현재 상태 */
  getTarget(targetType: ReportTargetType, targetId: string): Promise<ReportTargetDetail>;
  /** GET /reports (ownerProfileId는 제안) */
  listReports(params?: ReportListParams & PageParams): Promise<Page<AdminReportSummary>>;
  getReport(reportId: string): Promise<AdminReportDetail>;
  getReportCounts(targetType: ReportTargetType, targetId: string): Promise<ReportSummaryCounts>;
  getSnapshot(snapshotId: string): Promise<ReportSnapshot>;
  listActions(
    params: PageParams & { targetType?: ReportTargetType; targetId?: string; activeOnly?: boolean },
  ): Promise<Page<ModerationAction>>;
  createAction(input: CreateModerationActionInput): Promise<ModerationAction>;
}
