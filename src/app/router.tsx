import { Outlet, ScrollRestoration, createBrowserRouter } from 'react-router';
import { mockBackend } from '../clients';
import { MockScenarioPanel } from '../dev/MockScenarioPanel';
import { InvitationAcceptPage } from '../features/auth/InvitationAcceptPage';
import { PasswordResetConfirmPage, PasswordResetRequestPage } from '../features/auth/PasswordResetPages';
import { LoginPage } from '../features/auth/LoginPage';
import { RequireAuth } from '../features/auth/RequireAuth';
import { PlaceEditPage, PlaceNewPage } from '../features/places/PlaceEditorPage';
import { PlaceListPage } from '../features/places/PlaceListPage';
import { TaxonomyPage } from '../features/taxonomy/TaxonomyPage';
import { AdminDetailPage } from '../features/admins/AdminDetailPage';
import { AdminsPage } from '../features/admins/AdminsPage';
import { ModerationActionPage } from '../features/moderation/ModerationActionPage';
import { ReportDetailPage } from '../features/moderation/ReportDetailPage';
import { ReportTargetPage } from '../features/moderation/ReportTargetPage';
import { ReportsPage } from '../features/moderation/ReportsPage';
import { AppLayout } from './AppLayout';
import { SECTION_NAV } from './navigation';
import { HomePage } from './pages/HomePage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { NotFoundPage } from './pages/StatusPages';
import { RequirePermission } from './RequirePermission';

/** 모든 화면의 공통 뿌리. mock 모드면 개발 패널을 함께 띄운다. */
function AppRoot() {
  return (
    <>
      <ScrollRestoration />
      <Outlet />
      {mockBackend && <MockScenarioPanel backend={mockBackend} />}
    </>
  );
}

export const router = createBrowserRouter([
  {
    element: <AppRoot />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/password-reset', element: <PasswordResetRequestPage /> },
      { path: '/password-reset/confirm', element: <PasswordResetConfirmPage /> },
      { path: '/invitation', element: <InvitationAcceptPage /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppLayout />,
            children: [
              { index: true, element: <HomePage /> },
              {
                path: 'places',
                element: <RequirePermission permission="places:manage" />,
                children: [
                  { index: true, element: <PlaceListPage /> },
                  { path: 'new', element: <PlaceNewPage /> },
                  { path: ':placeId', element: <PlaceEditPage /> },
                ],
              },
              {
                path: 'taxonomy/*',
                element: (
                  <RequirePermission permission="taxonomy:manage">
                    <TaxonomyPage />
                  </RequirePermission>
                ),
              },
              {
                path: 'admins',
                element: <RequirePermission permission="admins:manage" />,
                children: [
                  { index: true, element: <AdminsPage /> },
                  { path: ':adminId', element: <AdminDetailPage /> },
                ],
              },
              {
                path: 'reports',
                element: <RequirePermission permission="reports:read" />,
                children: [
                  { index: true, element: <ReportsPage /> },
                  { path: 'restrictions', element: <ReportsPage /> },
                  { path: 'targets/:targetType/:targetId', element: <ReportTargetPage /> },
                  {
                    path: 'actions/new',
                    element: (
                      <RequirePermission permission="moderation:write">
                        <ModerationActionPage />
                      </RequirePermission>
                    ),
                  },
                  { path: ':reportId', element: <ReportDetailPage /> },
                ],
              },
              // 아직 만들지 않은 영역은 권한만 확인하는 빈 화면이다.
              ...SECTION_NAV.filter((item) => !['/places', '/taxonomy', '/admins', '/reports'].includes(item.path)).map(
                (item) => ({
                  path: `${item.path.slice(1)}/*`,
                  element: item.permission ? (
                    <RequirePermission permission={item.permission}>
                      <PlaceholderPage title={item.label} description={item.description} />
                    </RequirePermission>
                  ) : (
                    <PlaceholderPage title={item.label} description={item.description} />
                  ),
                }),
              ),
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
]);
