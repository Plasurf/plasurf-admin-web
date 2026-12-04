import { hashKey, useMutation, useQueryClient } from '@tanstack/react-query';
import { notifications } from '@mantine/notifications';
import { useClients } from '../../clients/ClientProvider';
import { isApiError } from '../../clients/errors';
import { sessionQueryKey } from './session';
import { markSessionEnded } from './sessionEnd';

export function useLogout() {
  const { auth } = useClients();
  const queryClient = useQueryClient();

  const endLocally = () => {
    markSessionEnded('logout');
    // 세션 외의 캐시는 다른 관리자에게 남지 않도록 지운다.
    queryClient.removeQueries({ predicate: (query) => query.queryHash !== hashKey(sessionQueryKey) });
    queryClient.setQueryData(sessionQueryKey, null);
  };

  return useMutation({
    mutationFn: () => auth.logout(),
    meta: { skipSessionExpiry: true },
    onSuccess: endLocally,
    onError: (error) => {
      // 이미 세션이 없으면 로그아웃된 것과 같다.
      if (isApiError(error) && error.status === 401) return endLocally();
      notifications.show({ color: 'red', message: '로그아웃하지 못했습니다. 잠시 후 다시 시도해 주세요.' });
    },
  });
}
