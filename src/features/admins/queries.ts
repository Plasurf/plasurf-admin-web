import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useClients } from '../../clients/ClientProvider';
import type { RoleCode } from '../../domain/admin';
import type { InviteAdminInput } from '../../domain/adminAccounts';
import { fetchAllPages } from '../../lib/fetchAllPages';
import { sessionQueryKey } from '../auth/session';

/** 초대 메일 접수 결과를 기다리는 동안 다시 읽는 간격 */
const DELIVERY_POLL_MS = 1500;

export const adminKeys = {
  all: ['admins'] as const,
  list: ['admins', 'list'] as const,
  detail: (adminId: string) => ['admins', 'detail', adminId] as const,
  roleHistory: (adminId: string) => ['admins', 'roleHistory', adminId] as const,
};

export function useAdminAccounts(enabled = true) {
  const { adminAccounts } = useClients();
  return useQuery({
    queryKey: adminKeys.list,
    enabled,
    queryFn: () => fetchAllPages((p) => adminAccounts.list(p)),
    refetchInterval: (query) =>
      query.state.data?.some((a) => a.invitationDelivery?.status === 'pending') ? DELIVERY_POLL_MS : false,
  });
}

export function useAdminAccount(adminId: string) {
  const { adminAccounts } = useClients();
  return useQuery({
    queryKey: adminKeys.detail(adminId),
    queryFn: () => adminAccounts.get(adminId),
    refetchInterval: (query) => (query.state.data?.invitationDelivery?.status === 'pending' ? DELIVERY_POLL_MS : false),
  });
}

/** 역할 부여·해제 이력(제안 API). 역할을 바꾸면 adminKeys.all 무효화로 다시 읽는다. */
export function useRoleAssignments(adminId: string) {
  const { adminAccounts } = useClients();
  return useQuery({
    queryKey: adminKeys.roleHistory(adminId),
    queryFn: () => fetchAllPages((p) => adminAccounts.listRoleAssignments(adminId, p)),
  });
}

export function useInviteAdmin() {
  const { adminAccounts } = useClients();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: InviteAdminInput) => adminAccounts.invite(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminKeys.all }),
  });
}

export function useReissueInvitation() {
  const { adminAccounts } = useClients();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (adminId: string) => adminAccounts.reissueInvitation(adminId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminKeys.all }),
  });
}

/** 역할 변경은 다음 요청부터 적용된다. 내 역할이 바뀌면 세션도 다시 확인해 메뉴를 갱신한다. */
export function useChangeRole() {
  const { adminAccounts } = useClients();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ adminId, role, grant }: { adminId: string; role: RoleCode; grant: boolean }) =>
      grant ? adminAccounts.grantRole(adminId, role) : adminAccounts.revokeRole(adminId, role),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.all }),
        queryClient.invalidateQueries({ queryKey: sessionQueryKey }),
      ]),
  });
}
