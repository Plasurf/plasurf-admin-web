import { useMutation, useQueryClient } from '@tanstack/react-query';
import { notifications } from '@mantine/notifications';
import { useClients } from '../../clients/ClientProvider';
import { isApiError } from '../../clients/errors';
import { endSession } from './sessionActions';

export function useLogout() {
  const { auth } = useClients();
  const queryClient = useQueryClient();

  const endLocally = () => endSession(queryClient, 'logout');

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
