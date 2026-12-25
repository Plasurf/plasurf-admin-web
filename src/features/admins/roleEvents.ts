import type { AdminRef, AdminRoleAssignment } from '../../domain/adminAccounts';

export interface RoleEvent {
  key: string;
  kind: 'grant' | 'revoke';
  roleCode: AdminRoleAssignment['roleCode'];
  at: string;
  by: AdminRef | null;
  /** 부여 사건이 아직 해제되지 않았는지 */
  current: boolean;
}

/** 부여·해제를 사건으로 펼쳐 최신순으로 정렬한다. 같은 시각이면 해제를 먼저 둔다. */
export function toRoleEvents(assignments: AdminRoleAssignment[]): RoleEvent[] {
  const events: RoleEvent[] = [];
  for (const a of assignments) {
    events.push({
      key: `${a.id}:grant`,
      kind: 'grant',
      roleCode: a.roleCode,
      at: a.grantedAt,
      by: a.grantedBy,
      current: !a.revokedAt,
    });
    if (a.revokedAt) {
      events.push({
        key: `${a.id}:revoke`,
        kind: 'revoke',
        roleCode: a.roleCode,
        at: a.revokedAt,
        by: a.revokedBy,
        current: false,
      });
    }
  }
  // 서버 시각은 소수 자릿수가 일정하지 않아 문자열이 아니라 시각으로 비교한다.
  return events.sort((x, y) => Date.parse(y.at) - Date.parse(x.at) || (x.kind === 'revoke' ? -1 : 1));
}
