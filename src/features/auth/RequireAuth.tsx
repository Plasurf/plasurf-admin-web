import { Navigate, Outlet, useLocation } from 'react-router';
import { FullPageError, FullPageLoader } from '../../components/FullPageStates';
import { CurrentSessionContext, useSession } from './session';
import { peekSessionEnd } from './sessionEnd';

export function RequireAuth() {
  const location = useLocation();
  const { data, isError, isFetching, refetch } = useSession();

  if (data) {
    return (
      <CurrentSessionContext.Provider value={data}>
        <Outlet />
      </CurrentSessionContext.Provider>
    );
  }

  if (data === null) {
    const reason = peekSessionEnd();
    if (reason === 'logout') return <Navigate to="/login" replace />;
    const params = new URLSearchParams();
    const next = location.pathname + location.search + location.hash;
    if (next !== '/') params.set('next', next);
    if (reason === 'expired') params.set('reason', 'expired');
    const query = params.toString();
    return <Navigate to={query ? `/login?${query}` : '/login'} replace />;
  }

  if (isError) return <FullPageError onRetry={() => void refetch()} retrying={isFetching} />;
  return <FullPageLoader />;
}
