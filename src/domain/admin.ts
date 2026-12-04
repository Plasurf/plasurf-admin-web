/** 관리자 역할 코드. 정책: policies/product-policy.md#관리자-계정과-역할 */
export const ROLE_CODES = ['OWNER', 'SUPERADMIN'] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

/** 역할 표시 정보. 역할이 늘어나면 여기에 추가한다. 권한은 역할별로 합산한다. */
export const ROLE_INFO: Record<RoleCode, { description: string }> = {
  OWNER: { description: '관리자 초대, 자신을 포함한 관리자의 SUPERADMIN 부여·해제' },
  SUPERADMIN: { description: '장소·분류 관리, 신고·증빙 열람, 노출 제한·해제, 다른 SUPERADMIN 초대·역할 관리' },
};

export interface AdminIdentity {
  id: string;
  email: string;
  /** 요청 시점에 적용되는 역할 */
  roleCodes: RoleCode[];
}

/** API 초안의 AdminSessionView. design/api/admin.md#관리자-세션-응답-형식 */
export interface AdminSession {
  admin: AdminIdentity;
  expiresAt: string;
}
