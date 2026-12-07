import type { DashboardSummary } from '../../domain/moderation';

/** 관리자 홈 운영 요약. design/api/admin.md#관리자-홈-운영-요약 */
export interface DashboardClient {
  /** GET /dashboard/summary (SUPERADMIN) */
  getSummary(): Promise<DashboardSummary>;
}
