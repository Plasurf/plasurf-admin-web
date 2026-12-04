import { createContext, useContext } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useClients } from '../../clients/ClientProvider';
import { isApiError } from '../../clients/errors';
import type { AdminSession } from '../../domain/admin';
import { markSessionEnded } from './sessionEnd';

export const sessionQueryKey = ['admin', 'session'] as const;

/**
 * 현재 관리자 세션. 세션이 없으면 data가 null이다.
 * 창에 다시 포커스할 때 재확인해 역할 변경·세션 폐기를 반영한다.
 */
export function useSession() {
  const { auth } = useClients();
  const queryClient = useQueryClient();
  return useQuery<AdminSession | null>({
    queryKey: sessionQueryKey,
    queryFn: async () => {
      try {
        return await auth.getMe();
      } catch (error) {
        if (isApiError(error) && error.status === 401) {
          if (queryClient.getQueryData(sessionQueryKey)) markSessionEnded('expired');
          return null;
        }
        throw error;
      }
    },
    staleTime: 30_000,
    retry: false,
  });
}

/** RequireAuth 아래에서 보장된 세션 */
export const CurrentSessionContext = createContext<AdminSession | null>(null);

export function useCurrentSession(): AdminSession {
  const session = useContext(CurrentSessionContext);
  if (!session) throw new Error('RequireAuth 안에서 사용해야 합니다.');
  return session;
}
