import type { ReactNode } from 'react';
import { Outlet } from 'react-router';
import { hasPermission, type Permission } from '../domain/permissions';
import { useCurrentSession } from '../features/auth/session';
import { ForbiddenPage } from './pages/StatusPages';

/** children이 없으면 하위 라우트(Outlet)를 보호한다. */
export function RequirePermission({ permission, children }: { permission: Permission; children?: ReactNode }) {
  const { admin } = useCurrentSession();
  if (!hasPermission(admin.roleCodes, permission)) return <ForbiddenPage />;
  return children ?? <Outlet />;
}
