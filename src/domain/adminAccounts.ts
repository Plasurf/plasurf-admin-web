import type { RoleCode } from './admin';
import { hasPermission } from './permissions';

/** design/api/admin.md#관리자-목록-응답-형식 */
export interface AdminAccountSummary {
  id: string;
  email: string;
  status: 'invited' | 'active';
  roleCodes: RoleCode[];
  createdAt: string;
  /** 최신 초대 메일 시도의 발송 상태. 시도가 없으면 null (확정) */
  invitationDelivery: InvitationDelivery | null;
  /** 현재 쓸 수 있는 초대 링크 정보 (제안 필드, 검토 중). 초대 중이 아니거나 미사용 링크가 없으면 null */
  invitation: { issuedAt: string; expiresAt: string } | null;
}

/** design/api/admin.md#관리자-목록-응답-형식 */
export type InvitationDeliveryStatus = 'pending' | 'accepted' | 'failed' | 'unknown';

export interface InvitationDelivery {
  status: InvitationDeliveryStatus;
  updatedAt: string;
}

export const INVITATION_DELIVERY_LABELS: Record<InvitationDeliveryStatus, string> = {
  pending: '접수 대기',
  accepted: '발송 접수됨',
  failed: '발송 실패',
  unknown: '접수 확인 불가',
};

/** GET /admins/{adminId} (design/api/admin.md) */
export interface AdminAccountDetail extends AdminAccountSummary {
  activatedAt: string | null;
  /** 표시 중인 초대 링크를 발급한 관리자. 링크나 발급자가 없으면 null */
  invitationIssuedBy: AdminRef | null;
}

export interface AdminRef {
  id: string;
  email: string;
}

/** 제안: GET /admins/{adminId}/role-assignments 항목. design/data-model.md의 admin_role_assignments */
export interface AdminRoleAssignment {
  id: string;
  roleCode: RoleCode;
  grantedAt: string;
  /** 초기 시스템 발급이면 null */
  grantedBy: AdminRef | null;
  revokedAt: string | null;
  revokedBy: AdminRef | null;
}

export interface InviteAdminInput {
  email: string;
  roleCodes: RoleCode[];
}

/** 일반 관리 기능에서 부여·해제할 수 있는 역할. OWNER는 제외한다. */
export const GRANTABLE_ROLES = ['SUPERADMIN'] as const satisfies readonly RoleCode[];
export type GrantableRole = (typeof GRANTABLE_ROLES)[number];

type Account = { id: string; roleCodes: readonly RoleCode[] };

export type RoleChangeDenial = 'NO_PERMISSION' | 'OWNER_PROTECTED' | 'SELF' | 'OWNER_ROLE';

/**
 * 역할 부여·해제 가능 여부. policies/product-policy.md#관리자-계정과-역할
 * - OWNER는 자신을 포함한 모든 관리자에게 SUPERADMIN을 부여·해제한다.
 * - SUPERADMIN은 다른 SUPERADMIN을 관리한다. OWNER 보유 계정은 대상이 아니고, 그 계정의 다른 역할도 바꿀 수 없다.
 * - OWNER 역할 자체는 일반 기능에서 부여·해제하지 않는다.
 */
export function roleChangeDenial(actor: Account, target: Account, role: RoleCode): RoleChangeDenial | null {
  if (role === 'OWNER') return 'OWNER_ROLE';
  if (!hasPermission(actor.roleCodes, 'admins:manage')) return 'NO_PERMISSION';
  if (actor.roleCodes.includes('OWNER')) return null;
  if (target.roleCodes.includes('OWNER')) return 'OWNER_PROTECTED';
  if (target.id === actor.id) return 'SELF';
  return null;
}

export const ROLE_CHANGE_DENIAL_MESSAGES: Record<RoleChangeDenial, string> = {
  NO_PERMISSION: '관리자를 관리할 권한이 없습니다.',
  OWNER_PROTECTED: 'OWNER 계정의 역할은 OWNER만 바꿀 수 있습니다.',
  SELF: '자신의 역할은 바꿀 수 없습니다. OWNER나 다른 SUPERADMIN에게 요청하세요.',
  OWNER_ROLE: 'OWNER 역할은 일반 관리 기능에서 부여·해제하지 않습니다.',
};

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
