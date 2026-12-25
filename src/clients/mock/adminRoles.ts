import type { RoleCode } from '../../domain/admin';
import { hasPermission } from '../../domain/permissions';
import { revokeUnusedTokens } from './authTokens';
import type { MockState } from './store';

/** 역할 부여 이력 한 행을 남긴다. */
export function recordRoleGrant(
  draft: MockState,
  now: number,
  adminId: string,
  roleCode: RoleCode,
  actorId: string | null,
) {
  draft.roleAssignments.push({
    id: crypto.randomUUID(),
    adminId,
    roleCode,
    grantedBy: actorId,
    grantedAt: new Date(now).toISOString(),
    revokedBy: null,
    revokedAt: null,
  });
}

/**
 * 역할을 바꾼다. 부여는 새 이력 행, 해제는 현재 행에 해제자·시각을 남긴다(계정과 이력은 유지).
 * 초대 권한을 잃으면 그 관리자가 보낸 미사용 초대 링크를 폐기한다.
 */
export function applyRoleChange(
  draft: MockState,
  now: number,
  adminId: string,
  roleCodes: RoleCode[],
  actorId: string | null,
) {
  const admin = draft.admins.find((a) => a.id === adminId);
  if (!admin) return;
  for (const role of roleCodes.filter((r) => !admin.roleCodes.includes(r))) {
    recordRoleGrant(draft, now, adminId, role, actorId);
  }
  for (const role of admin.roleCodes.filter((r) => !roleCodes.includes(r))) {
    const current = draft.roleAssignments.find((a) => a.adminId === adminId && a.roleCode === role && !a.revokedAt);
    if (current) {
      current.revokedAt = new Date(now).toISOString();
      current.revokedBy = actorId;
    }
  }
  admin.roleCodes = roleCodes;
  if (hasPermission(roleCodes, 'admins:manage')) return;
  revokeUnusedTokens(draft, now, (t) => t.purpose === 'INVITATION' && t.issuedByAdminId === adminId);
}
