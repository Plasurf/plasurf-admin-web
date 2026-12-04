import type { RoleCode } from './admin';

/**
 * 화면 단위 권한. 메뉴·버튼 표시에만 쓰고 최종 판정은 서버가 한다.
 * 대상별 세부 규칙(OWNER 계정 보호 등)은 관리자 관리 화면에서 별도로 다룬다.
 */
export type Permission = 'admins:manage' | 'reports:read' | 'moderation:write' | 'places:manage' | 'taxonomy:manage';

const ROLE_PERMISSIONS: Record<RoleCode, readonly Permission[]> = {
  OWNER: ['admins:manage'],
  SUPERADMIN: ['admins:manage', 'reports:read', 'moderation:write', 'places:manage', 'taxonomy:manage'],
};

/** 역할별 권한은 합산한다. */
export function hasPermission(roleCodes: readonly RoleCode[], permission: Permission): boolean {
  return roleCodes.some((role) => ROLE_PERMISSIONS[role]?.includes(permission));
}

export const PERMISSION_LABELS: Record<Permission, string> = {
  'admins:manage': '관리자 초대·역할 관리',
  'reports:read': '신고·증빙 열람',
  'moderation:write': '노출 제한·해제',
  'places:manage': '장소 관리',
  'taxonomy:manage': '카테고리·레이블 관리',
};

/** 보유 역할에서 합산한 권한 목록 */
export function permissionsOf(roleCodes: readonly RoleCode[]): Permission[] {
  return (Object.keys(PERMISSION_LABELS) as Permission[]).filter((p) => hasPermission(roleCodes, p));
}
