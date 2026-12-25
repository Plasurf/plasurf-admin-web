import type { RoleCode } from '../../domain/admin';
import { issueToken, settleInvitations } from './authTokens';
import type { MockAdminRecord, MockState } from './store';

/** 모든 mock 계정의 공통 비밀번호 (15자 이상) */
export const MOCK_PASSWORD = 'plasurf admin 2026';

const OWNER_ID = '00000000-0000-4000-8000-000000000001';
const SUPER_ID = '00000000-0000-4000-8000-000000000002';
const INVITED_ID = '00000000-0000-4000-8000-000000000003';

export function seedAuthState(
  now: number,
): Pick<
  MockState,
  | 'admins'
  | 'roleAssignments'
  | 'sessions'
  | 'currentSessionId'
  | 'throttles'
  | 'resetRequestLog'
  | 'tokens'
  | 'outbox'
  | 'emailDeliveryOutcome'
> {
  const admin = (id: string, email: string, status: MockAdminRecord['status'], roleCodes: RoleCode[]) => ({
    id,
    email,
    password: MOCK_PASSWORD,
    status,
    roleCodes,
    createdAt: '2026-11-01T00:00:00.000Z',
    activatedAt: status === 'ACTIVE' ? '2026-11-01T01:00:00.000Z' : null,
  });
  const assignment = (
    n: number,
    adminId: string,
    roleCode: RoleCode,
    grantedBy: string | null,
    grantedAt: string,
    revokedBy: string | null = null,
    revokedAt: string | null = null,
  ) => ({
    id: `37000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    adminId,
    roleCode,
    grantedBy,
    grantedAt,
    revokedBy,
    revokedAt,
  });
  const seeded = {
    admins: [
      admin(OWNER_ID, 'owner@plasurf.test', 'ACTIVE', ['OWNER', 'SUPERADMIN']),
      admin(SUPER_ID, 'super@plasurf.test', 'ACTIVE', ['SUPERADMIN']),
      admin(INVITED_ID, 'invited@plasurf.test', 'INVITED', ['SUPERADMIN']),
    ],
    // 역할 이력: 최초 OWNER는 초기 설정(부여자 없음), super@는 해제 후 재부여된 이력이 있다.
    roleAssignments: [
      assignment(1, OWNER_ID, 'OWNER', null, '2026-11-01T00:00:00.000Z'),
      assignment(2, OWNER_ID, 'SUPERADMIN', null, '2026-11-01T00:00:00.000Z'),
      assignment(3, SUPER_ID, 'SUPERADMIN', OWNER_ID, '2026-11-01T01:00:00.000Z', OWNER_ID, '2026-11-10T05:00:00.000Z'),
      assignment(4, SUPER_ID, 'SUPERADMIN', OWNER_ID, '2026-11-12T02:00:00.000Z'),
      assignment(5, INVITED_ID, 'SUPERADMIN', SUPER_ID, new Date(now).toISOString()),
    ],
    sessions: [],
    currentSessionId: null,
    throttles: {},
    resetRequestLog: { source: [], byEmail: {} },
    tokens: [],
    outbox: [],
    emailDeliveryOutcome: 'accepted' as const,
  };
  // super@가 1시간 전에 invited@를 초대했고 메일 접수가 확인돼 링크가 활성화된 상태로 시작한다.
  // super@의 역할을 빼면 이 링크가 폐기된다.
  issueToken(seeded as unknown as MockState, now - 60 * 60 * 1000, INVITED_ID, 'INVITATION', SUPER_ID);
  settleInvitations(seeded as unknown as MockState, now);
  return seeded;
}
