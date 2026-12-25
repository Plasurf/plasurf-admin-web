import type { RoleCode } from '../../domain/admin';
import type {
  AdminAccountDetail,
  AdminAccountSummary,
  AdminRoleAssignment,
  InvitationDelivery,
  InviteAdminInput,
} from '../../domain/adminAccounts';
import type { Page, PageParams } from './common';

/** 관리자 초대와 역할. design/api/admin.md#관리자-초대와-역할 */
export interface AdminAccountsClient {
  /** email을 주면 정규화한 이메일과 정확히 일치하는 계정만. 초대 응답이 끊기거나 중복일 때 확인에 쓴다. */
  list(params?: PageParams & { email?: string }): Promise<Page<AdminAccountSummary>>;
  /** GET /admins/{adminId}: 요약에 활성화 시각과 표시 중인 초대 링크의 발급자를 더한다. */
  get(adminId: string): Promise<AdminAccountDetail>;
  /** 201 AdminAccountSummary. 메일 발송이 실패하거나 확인되지 않아도 초대 계정은 남고 재발급할 수 있다. */
  invite(input: InviteAdminInput): Promise<AdminAccountSummary>;
  /** 202 { invitationDelivery }. 기존 미사용 링크를 폐기하고 새 링크를 보낸다. 활성 계정에는 쓸 수 없다(409). */
  reissueInvitation(adminId: string): Promise<{ invitationDelivery: InvitationDelivery }>;
  /** GET /admins/{adminId}/role-assignments: 역할 부여·해제 이력. grantedAt → id 내림차순 */
  listRoleAssignments(adminId: string, params?: PageParams): Promise<Page<AdminRoleAssignment>>;
  grantRole(adminId: string, roleCode: RoleCode): Promise<void>;
  /** 초대 권한을 잃으면 그 관리자가 보낸 미사용 초대 링크가 폐기된다. */
  revokeRole(adminId: string, roleCode: RoleCode): Promise<void>;
}
