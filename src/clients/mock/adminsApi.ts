import type { RoleCode } from '../../domain/admin';
import {
  EMAIL_PATTERN,
  GRANTABLE_ROLES,
  normalizeEmail,
  roleChangeDenial,
  type AdminAccountDetail,
  type AdminAccountSummary,
  type AdminRef,
  type AdminRoleAssignment,
  type InvitationDelivery,
  type InviteAdminInput,
} from '../../domain/adminAccounts';
import { ApiError } from '../errors';
import type { PageParams } from '../ports/common';
import { applyRoleChange, recordRoleGrant } from './adminRoles';
import { requirePermission } from './authSession';
import { activeInvitation, invitationDeliveryView, issueToken } from './authTokens';
import { paginate } from './paginate';
import type { MockAdminRecord, MockState, MockStore } from './store';

const forbidden = (message: string) => new ApiError(403, 'FORBIDDEN', message);
const notFound = () => new ApiError(404, 'NOT_FOUND', '관리자를 찾을 수 없습니다.');

function toSummary(admin: MockAdminRecord, state: MockState, now: number): AdminAccountSummary {
  // 발송 접수가 확인돼 활성화된 링크만 보여준다. 새 시도가 실패·확인 불가여도 이전 활성 링크가 남을 수 있다.
  const token = admin.status === 'INVITED' ? activeInvitation(state, admin.id) : undefined;
  return {
    id: admin.id,
    email: admin.email,
    status: admin.status === 'ACTIVE' ? 'active' : 'invited',
    roleCodes: [...admin.roleCodes],
    createdAt: admin.createdAt,
    invitationDelivery: invitationDeliveryView(admin, now),
    // 만료된 링크도 보여줘야 재발급이 필요한지 알 수 있다.
    invitation: token ? { issuedAt: token.issuedAt, expiresAt: token.expiresAt! } : null,
  };
}

export function createAdminsApi(store: MockStore) {
  const { now, iso } = store;

  function assertCanChange(actor: MockAdminRecord, adminId: string, role: RoleCode): MockAdminRecord {
    const target = store.getState().admins.find((a) => a.id === adminId);
    if (!target) throw notFound();
    const denial = roleChangeDenial(actor, target, role);
    if (denial) throw forbidden('이 관리자의 역할을 바꿀 수 없습니다.');
    return target;
  }

  return {
    /** GET /admins: email을 주면 정규화한 이메일과 정확히 일치하는 계정만 */
    async list(params: PageParams & { email?: string } = {}) {
      await store.respond();
      requirePermission(store, 'admins:manage');
      const state = store.getState();
      const email = params.email ? normalizeEmail(params.email) : null;
      const sorted = [...state.admins]
        .filter((a) => !email || a.email === email)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
      return paginate(
        sorted.map((a) => toSummary(a, state, now())),
        params,
        50,
      );
    },

    /** 제안 GET /admins/{adminId}/role-assignments: 역할 부여·해제 이력, 최근 부여 순 */
    async listRoleAssignments(adminId: string, params?: PageParams) {
      await store.respond();
      requirePermission(store, 'admins:manage');
      const state = store.getState();
      if (!state.admins.some((a) => a.id === adminId)) throw notFound();
      const ref = (id: string | null): AdminRef | null => {
        const admin = id ? state.admins.find((a) => a.id === id) : undefined;
        return admin ? { id: admin.id, email: admin.email } : null;
      };
      const items: AdminRoleAssignment[] = state.roleAssignments
        .filter((a) => a.adminId === adminId)
        .sort((a, b) => b.grantedAt.localeCompare(a.grantedAt) || b.id.localeCompare(a.id))
        .map((a) => ({
          id: a.id,
          roleCode: a.roleCode,
          grantedAt: a.grantedAt,
          grantedBy: ref(a.grantedBy),
          revokedAt: a.revokedAt,
          revokedBy: ref(a.revokedBy),
        }));
      return paginate(items, params, 50);
    },

    async get(adminId: string): Promise<AdminAccountDetail> {
      await store.respond();
      requirePermission(store, 'admins:manage');
      const state = store.getState();
      const admin = state.admins.find((a) => a.id === adminId);
      if (!admin) throw notFound();
      // 표시 중인 초대 링크의 발급자
      const token = admin.status === 'INVITED' ? activeInvitation(state, admin.id) : undefined;
      const issuer = token && state.admins.find((a) => a.id === token.issuedByAdminId);
      return {
        ...toSummary(admin, state, now()),
        activatedAt: admin.activatedAt ?? null,
        invitationIssuedBy: issuer ? { id: issuer.id, email: issuer.email } : null,
      };
    },

    async invite(input: InviteAdminInput): Promise<AdminAccountSummary> {
      await store.respond();
      const actor = requirePermission(store, 'admins:manage');
      const email = normalizeEmail(input.email);
      const roles = input.roleCodes;
      // 이메일 형식 오류는 요청 형식 오류(400 VALIDATION_FAILED, fieldErrors 생략)다. ADMIN_INVALID는 roleCodes 오류만 쓴다.
      if (!EMAIL_PATTERN.test(email)) {
        throw new ApiError(400, 'VALIDATION_FAILED', '이메일 형식을 확인해 주세요.');
      }
      const fieldErrors = [];
      // 역할 배열이 비었거나, 부여할 수 없는 역할이 있거나, 같은 역할이 반복되면 400 ADMIN_INVALID
      if (roles.length === 0) fieldErrors.push({ field: 'roleCodes', code: 'REQUIRED' });
      else if (roles.some((r) => !(GRANTABLE_ROLES as readonly string[]).includes(r))) {
        fieldErrors.push({ field: 'roleCodes', code: 'UNSUPPORTED_VALUE' });
      } else if (new Set(roles).size !== roles.length) {
        fieldErrors.push({ field: 'roleCodes', code: 'DUPLICATE' });
      }
      if (fieldErrors.length) throw new ApiError(400, 'ADMIN_INVALID', '입력값을 확인해 주세요.', { fieldErrors });
      // 이메일은 대소문자를 구분하지 않고 고유하다.
      if (store.getState().admins.some((a) => a.email === email)) {
        // 추가 발송이나 역할 변경 없이 기존 계정을 유지한다.
        throw new ApiError(409, 'ADMIN_EMAIL_IN_USE', '이미 등록된 관리자 이메일입니다.');
      }
      const admin: MockAdminRecord = {
        id: crypto.randomUUID(),
        email,
        // 최초 비밀번호는 무작위 값. 초대받은 관리자가 링크로 새 비밀번호를 설정한다.
        password: crypto.randomUUID(),
        status: 'INVITED',
        roleCodes: roles,
        createdAt: iso(),
      };
      // 계정·부여 역할·링크를 함께 저장한다.
      store.update((draft) => {
        draft.admins.push(admin);
        for (const role of roles) recordRoleGrant(draft, now(), admin.id, role, actor.id);
        issueToken(draft, now(), admin.id, 'INVITATION', actor.id);
      });
      const state = store.getState();
      return toSummary(
        state.admins.find((a) => a.id === admin.id)!,
        state,
        now(),
      );
    },

    async reissueInvitation(adminId: string): Promise<{ invitationDelivery: InvitationDelivery }> {
      await store.respond();
      const actor = requirePermission(store, 'admins:manage');
      const target = store.getState().admins.find((a) => a.id === adminId);
      if (!target) throw notFound();
      if (target.status !== 'INVITED') {
        throw new ApiError(409, 'ADMIN_NOT_INVITED', '이미 활성화된 계정에는 초대 링크를 보내지 않습니다.');
      }
      store.update((draft) => {
        issueToken(draft, now(), adminId, 'INVITATION', actor.id);
      });
      const updated = store.getState().admins.find((a) => a.id === adminId)!;
      return { invitationDelivery: invitationDeliveryView(updated, now())! };
    },

    async grantRole(adminId: string, roleCode: RoleCode): Promise<void> {
      await store.respond();
      const actor = requirePermission(store, 'admins:manage');
      const target = assertCanChange(actor, adminId, roleCode);
      if (target.roleCodes.includes(roleCode)) return; // 이미 있으면 그대로 성공
      store.update((draft) => applyRoleChange(draft, now(), adminId, [...target.roleCodes, roleCode], actor.id));
    },

    async revokeRole(adminId: string, roleCode: RoleCode): Promise<void> {
      await store.respond();
      const actor = requirePermission(store, 'admins:manage');
      const target = assertCanChange(actor, adminId, roleCode);
      if (!target.roleCodes.includes(roleCode)) return;
      // 계정과 이력은 남기고 역할만 해제한다. 다음 요청부터 적용된다.
      store.update((draft) =>
        applyRoleChange(
          draft,
          now(),
          adminId,
          target.roleCodes.filter((r) => r !== roleCode),
          actor.id,
        ),
      );
    },
  };
}
