import type { AdminSession, RoleCode } from '../../domain/admin';
import type {
  AdminAccountDetail,
  AdminAccountSummary,
  AdminRoleAssignment,
  InvitationDelivery,
} from '../../domain/adminAccounts';
import type { DashboardSummary } from '../../domain/moderation';
import type {
  AdminReportDetail,
  AdminReportSummary,
  ModerationAction,
  ReportSnapshot,
  ReportSummaryCounts,
  ReportTargetSummary,
} from '../../domain/moderation';
import type { AdminPlace, AdminPlaceSummary, PlacePhotoUpload } from '../../domain/place';
import { imageContentType } from '../../domain/image';
import type { AdminCategory, AdminLabel } from '../../domain/taxonomy';
import type { AdminClients, LinkValidation, Page } from '../ports';
import { createRequester, type Requester, type RequestOptions } from './request';

/** POST /place-photo-uploads 응답의 업로드 대상(common.yaml UploadTarget) */
interface PhotoUploadTarget {
  uploadId: string;
  upload: { method: 'PUT'; url: string; headers: Record<string, string> };
}

/** 증빙 응답의 사진은 관리 API 기본 주소 뒤에 붙는 accessPath로 온다. */
type SnapshotResponse = Omit<ReportSnapshot, 'photos'> & { photos: { id: string; accessPath: string }[] };

/**
 * 관리 API(design/api/admin.md) HTTP 구현. 경로·쿼리·본문은 계약 이름을 그대로 쓰고,
 * 화면 타입과 다른 곳(증빙 사진 주소)만 여기서 바꾼다.
 */
export function createHttpClients(baseUrl: string, request: Requester = createRequester(baseUrl)): AdminClients {
  const get = <T>(path: string, query?: RequestOptions['query']) => request<T>('GET', path, { query });
  const send = <T>(method: string, path: string, body?: unknown) => request<T>(method, path, { body });
  const seg = encodeURIComponent;

  return {
    auth: {
      login: (input) => send<AdminSession>('POST', '/auth/session', input),
      logout: () => send<void>('DELETE', '/auth/session'),
      getMe: () => get<AdminSession>('/me'),
      validateLink: (input) => send<LinkValidation>('POST', '/auth/link-validations', input),
      requestPasswordReset: (input) => send<void>('POST', '/auth/password-reset-requests', input),
      resetPassword: (input) => send<void>('POST', '/auth/password-resets', input),
      acceptInvitation: (input) => send<void>('POST', '/auth/invitation-acceptances', input),
    },
    adminAccounts: {
      list: (params = {}) => get<Page<AdminAccountSummary>>('/admins', { ...params }),
      get: (adminId) => get<AdminAccountDetail>(`/admins/${seg(adminId)}`),
      listRoleAssignments: (adminId, params = {}) =>
        get<Page<AdminRoleAssignment>>(`/admins/${seg(adminId)}/role-assignments`, { ...params }),
      invite: (input) => send<AdminAccountSummary>('POST', '/admin-invitations', input),
      reissueInvitation: (adminId) =>
        send<{ invitationDelivery: InvitationDelivery }>('POST', `/admins/${seg(adminId)}/invitations`),
      grantRole: (adminId, roleCode: RoleCode) => send<void>('PUT', `/admins/${seg(adminId)}/roles/${seg(roleCode)}`),
      revokeRole: (adminId, roleCode: RoleCode) =>
        send<void>('DELETE', `/admins/${seg(adminId)}/roles/${seg(roleCode)}`),
    },
    dashboard: {
      getSummary: () => get<DashboardSummary>('/dashboard/summary'),
    },
    places: {
      search: (params) => get<Page<AdminPlaceSummary>>('/places', { ...params }),
      get: (placeId) => get<AdminPlace>(`/places/${seg(placeId)}`),
      create: (input) => send<AdminPlace>('POST', '/places', input),
      update: (placeId, input, expectedVersion) =>
        send<AdminPlace>('PATCH', `/places/${seg(placeId)}`, { ...input, expectedVersion }),
      // 업로드 주소를 받아 원본을 저장소로 직접 PUT 한다. 서명에 포함된 헤더를 그대로 보낸다.
      startPhotoUpload: async (file) => {
        const target = await send<PhotoUploadTarget>('POST', '/place-photo-uploads', {
          contentType: imageContentType(file),
          sizeBytes: file.size,
        });
        const response = await fetch(target.upload.url, {
          method: target.upload.method,
          headers: target.upload.headers,
          body: file,
        });
        if (!response.ok) throw new Error(`사진 원본 전송 실패: ${response.status}`);
        return { uploadId: target.uploadId };
      },
      getPhotoUpload: (uploadId) => get<PlacePhotoUpload>(`/place-photo-uploads/${seg(uploadId)}`),
    },
    moderation: {
      listTargets: (params = {}) => get<Page<ReportTargetSummary>>('/report-targets', { ...params }),
      listReports: (params = {}) => get<Page<AdminReportSummary>>('/reports', { ...params }),
      getReport: (reportId) => get<AdminReportDetail>(`/reports/${seg(reportId)}`),
      getReportCounts: (targetType, targetId) => get<ReportSummaryCounts>('/reports/summary', { targetType, targetId }),
      // 사진은 브라우저가 이미지 주소로 바로 불러오고, 서버가 302로 서명 URL에 연결한다.
      getSnapshot: async (snapshotId) => {
        const { photos, ...snapshot } = await get<SnapshotResponse>(`/report-snapshots/${seg(snapshotId)}`);
        return { ...snapshot, photos: photos.map(({ id, accessPath }) => ({ id, url: `${baseUrl}${accessPath}` })) };
      },
      listActions: (params) => get<Page<ModerationAction>>('/moderation-actions', { ...params }),
      createAction: (input) => send<ModerationAction>('POST', '/moderation-actions', input),
    },
    taxonomy: {
      listCategories: (params = {}) => get<Page<AdminCategory>>('/place-categories', { ...params }),
      createCategory: (input) => send<AdminCategory>('POST', '/place-categories', input),
      updateCategory: (code, input) => send<AdminCategory>('PATCH', `/place-categories/${seg(code)}`, input),
      listLabels: (params = {}) => get<Page<AdminLabel>>('/place-labels', { ...params }),
      createLabel: (input) => send<AdminLabel>('POST', '/place-labels', input),
      updateLabel: (code, input) => send<AdminLabel>('PATCH', `/place-labels/${seg(code)}`, input),
    },
  };
}
