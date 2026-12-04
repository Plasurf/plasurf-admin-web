import type { RoleCode } from '../../domain/admin';
import type {
  AdminAccountDetail,
  AdminAccountSummary,
  InvitationDelivery,
  InviteAdminInput,
} from '../../domain/adminAccounts';
import type { Page, PageParams } from './common';

/** 관리자 초대와 역할. design/api/admin.md#관리자-초대와-역할 */
export interface AdminAccountsClient {
  list(params?: PageParams): Promise<Page<AdminAccountSummary>>;
  /** 관리자 한 명의 상세 (API 초안에 없음, 제안) */
  get(adminId: string): Promise<AdminAccountDetail>;
  /** 201 AdminAccountSummary. 메일 발송이 실패하거나 확인되지 않아도 초대 계정은 남고 재발급할 수 있다. */
  invite(input: InviteAdminInput): Promise<AdminAccountSummary>;
  /** 202 { invitationDelivery }. 기존 미사용 링크를 폐기하고 새 링크를 보낸다. 활성 계정에는 쓸 수 없다(409). */
  reissueInvitation(adminId: string): Promise<{ invitationDelivery: InvitationDelivery }>;
  grantRole(adminId: string, roleCode: RoleCode): Promise<void>;
  /** 초대 권한을 잃으면 그 관리자가 보낸 미사용 초대 링크가 폐기된다. */
  revokeRole(adminId: string, roleCode: RoleCode): Promise<void>;
}
