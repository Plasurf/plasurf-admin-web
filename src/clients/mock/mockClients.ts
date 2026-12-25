import { imageContentType } from '../../domain/image';
import { ApiError } from '../errors';
import type { AdminClients } from '../ports';
import type { MockBackend } from './mockBackend';

/**
 * 실제 서버는 요청마다 요청 ID를 발급하고 오류 본문의 requestId로 돌려준다(design/api/README.md#오류와-재시도).
 * mock도 모든 오류에 요청 ID를 붙인다.
 */
function withRequestIds(clients: AdminClients): AdminClients {
  const wrap =
    (fn: (...args: unknown[]) => Promise<unknown>) =>
    async (...args: unknown[]) => {
      try {
        return await fn(...args);
      } catch (error) {
        if (!(error instanceof ApiError) || error.requestId) throw error;
        throw new ApiError(error.status, error.code, error.message, {
          fieldErrors: error.fieldErrors,
          retryAfterSeconds: error.retryAfterSeconds ?? undefined,
          details: error.details,
          requestId: `req_mock_${crypto.randomUUID().slice(0, 8)}`,
        });
      }
    };
  return Object.fromEntries(
    Object.entries(clients).map(([name, client]) => [
      name,
      Object.fromEntries(
        Object.entries(client as Record<string, (...args: unknown[]) => Promise<unknown>>).map(([method, fn]) => [
          method,
          wrap(fn),
        ]),
      ),
    ]),
  ) as unknown as AdminClients;
}

/** accessPath(/report-snapshots/{snapshotId}/photos/{photoId})를 가짜 서버의 사진 열람으로 따라간다. */
async function followMockPhotoPath(moderation: MockBackend['moderation'], accessPath: string) {
  const match = /^\/report-snapshots\/([^/]+)\/photos\/([^/]+)$/.exec(accessPath);
  if (!match) throw new Error(`알 수 없는 증빙 사진 경로: ${accessPath}`);
  const { location } = await moderation.getSnapshotPhoto(match[1]!, match[2]!);
  return location;
}

export function createMockClients(backend: MockBackend): AdminClients {
  const { auth, adminAccounts, places, taxonomy, moderation } = backend;
  return withRequestIds({
    auth: {
      login: (input) => auth.login(input),
      logout: () => auth.logout(),
      getMe: () => auth.getMe(),
      validateLink: (input) => auth.validateLink(input),
      requestPasswordReset: (input) => auth.requestPasswordReset(input),
      resetPassword: (input) => auth.resetPassword(input),
      acceptInvitation: (input) => auth.acceptInvitation(input),
    },
    adminAccounts: {
      list: (params) => adminAccounts.list(params),
      get: (adminId) => adminAccounts.get(adminId),
      listRoleAssignments: (adminId, params) => adminAccounts.listRoleAssignments(adminId, params),
      invite: (input) => adminAccounts.invite(input),
      reissueInvitation: (adminId) => adminAccounts.reissueInvitation(adminId),
      grantRole: (adminId, roleCode) => adminAccounts.grantRole(adminId, roleCode),
      revokeRole: (adminId, roleCode) => adminAccounts.revokeRole(adminId, roleCode),
    },
    dashboard: {
      getSummary: () => moderation.getDashboardSummary(),
    },
    places: {
      search: (params) => places.search(params),
      get: (placeId) => places.get(placeId),
      create: (input) => places.create(input),
      update: (placeId, input, expectedVersion) => places.update(placeId, { ...input, expectedVersion }),
      // 실제 HTTP 구현은 발급받은 upload.url로 파일을 PUT 한다. mock은 저장소 전송을 흉내 낸다.
      startPhotoUpload: async (file) => {
        const created = await places.createPhotoUpload({ contentType: imageContentType(file), sizeBytes: file.size });
        await places.transferPhotoUpload(created.uploadId, file);
        return { uploadId: created.uploadId };
      },
      getPhotoUpload: (uploadId) => places.getPhotoUpload(uploadId),
    },
    moderation: {
      listTargets: (params) => moderation.listTargets(params),
      listReports: (params) => moderation.listReports(params),
      getReport: (reportId) => moderation.getReport(reportId),
      getReportCounts: (type, id) => moderation.getReportCounts(type, id),
      // HTTP 어댑터는 관리 API 기본 주소(/api/v1 포함) 뒤에 accessPath를 붙여 url로 준다(브라우저가 302를 따라간다).
      // mock은 HTTP 경로가 없으므로 같은 경로를 가짜 서버의 사진 열람으로 풀어 Location의 이미지 주소를 쓴다.
      getSnapshot: async (snapshotId) => {
        const { photos, ...snapshot } = await moderation.getSnapshot(snapshotId);
        return {
          ...snapshot,
          photos: await Promise.all(
            photos.map(async ({ id, accessPath }) => ({ id, url: await followMockPhotoPath(moderation, accessPath) })),
          ),
        };
      },
      listActions: (params) => moderation.listActions(params),
      createAction: (input) => moderation.createAction(input),
    },
    taxonomy: {
      listCategories: (params) => taxonomy.listCategories(params),
      createCategory: (input) => taxonomy.createCategory(input),
      updateCategory: (code, input) => taxonomy.updateCategory(code, input),
      listLabels: (params) => taxonomy.listLabels(params),
      createLabel: (input) => taxonomy.createLabel(input),
      updateLabel: (code, input) => taxonomy.updateLabel(code, input),
    },
  });
}
