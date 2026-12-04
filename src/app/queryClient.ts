import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { isApiError } from '../clients/errors';
import { sessionQueryKey } from '../features/auth/session';
import { markSessionEnded } from '../features/auth/sessionEnd';

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: { skipSessionExpiry?: boolean };
  }
}

/**
 * 어떤 요청이든 401을 받으면 세션을 비운다. RequireAuth가 로그인 화면으로 보내고
 * 로그인 후 원래 경로로 돌아온다. 로그인·로그아웃처럼 401을 직접 처리하는 요청은 제외한다.
 */
export function createQueryClient() {
  const handleError = (error: unknown) => {
    // API 오류가 아닌 예외(코드 오류)는 원인을 볼 수 있게 남긴다. 화면에는 일반 오류로 보인다.
    if (!isApiError(error)) console.error('[plasurf-admin]', error);
    if (!isApiError(error) || error.status !== 401) return;
    if (!queryClient.getQueryData(sessionQueryKey)) return;
    markSessionEnded('expired');
    queryClient.setQueryData(sessionQueryKey, null);
  };

  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        // 이어 읽던 커서가 무효가 되면(400 INVALID_CURSOR) 커서를 버리고 첫 페이지부터 다시 읽는다.
        if (isApiError(error) && error.code === 'INVALID_CURSOR') {
          void queryClient.resetQueries({ queryKey: query.queryKey, exact: true });
          return;
        }
        handleError(error);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (!mutation.meta?.skipSessionExpiry) handleError(error);
      },
    }),
    defaultOptions: {
      queries: {
        // 4xx는 다시 시도해도 결과가 같다.
        retry: (failureCount, error) => !(isApiError(error) && error.status < 500) && failureCount < 2,
      },
    },
  });
  return queryClient;
}
