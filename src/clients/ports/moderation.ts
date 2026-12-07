import type {
  AdminReportDetail,
  AdminReportSummary,
  CreateModerationActionInput,
  ModerationAction,
  ReportListParams,
  ReportSnapshot,
  ReportSummaryCounts,
  ReportTargetSummary,
  ReportTargetType,
} from '../../domain/moderation';
import type { Page, PageParams } from './common';

/** 신고 증빙과 노출 제한. design/api/admin.md#신고-증빙과-노출-제한 */
export interface ModerationClient {
  /** GET /report-targets: 대상별 집계. 최근 신고 시각 → 대상 유형 → 대상 ID 순 */
  listTargets(
    params?: PageParams & { targetType?: ReportTargetType; restricted?: boolean },
  ): Promise<Page<ReportTargetSummary>>;
  /** GET /reports: 접수 시각 → ID 내림차순 */
  listReports(params?: ReportListParams & PageParams): Promise<Page<AdminReportSummary>>;
  getReport(reportId: string): Promise<AdminReportDetail>;
  /** GET /reports/summary */
  getReportCounts(targetType: ReportTargetType, targetId: string): Promise<ReportSummaryCounts>;
  getSnapshot(snapshotId: string): Promise<ReportSnapshot>;
  /** GET /moderation-actions. activeOnly=true면 각 행에 targetPreview가 온다. */
  listActions(
    params: PageParams & { targetType?: ReportTargetType; targetId?: string; activeOnly?: boolean },
  ): Promise<Page<ModerationAction>>;
  createAction(input: CreateModerationActionInput): Promise<ModerationAction>;
}
