import { imageContentType } from '../../domain/image';
import type { AdminClients } from '../ports';
import type { MockBackend } from './mockBackend';

export function createMockClients(backend: MockBackend): AdminClients {
  const { auth, adminAccounts, places, taxonomy, moderation } = backend;
  return {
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
      getTarget: (type, id) => moderation.getTarget(type, id),
      listReports: (params) => moderation.listReports(params),
      getReport: (reportId) => moderation.getReport(reportId),
      getReportCounts: (type, id) => moderation.getReportCounts(type, id),
      getSnapshot: (snapshotId) => moderation.getSnapshot(snapshotId),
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
  };
}
