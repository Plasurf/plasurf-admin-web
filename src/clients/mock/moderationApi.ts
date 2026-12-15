import {
  MODERATION_REASON_MAX_LENGTH,
  canLinkReport,
  type AdminReportDetail,
  type AdminReportSummary,
  type CreateModerationActionInput,
  type DashboardSummary,
  type ModerationAction,
  type ReportListParams,
  type ReportSnapshot,
  type ReportSummaryCounts,
  type TargetPreview,
  type ReportTargetSummary,
  type ReportTargetType,
  type SnapshotContent,
} from '../../domain/moderation';
import { RETENTION_DAYS, latestRetention } from '../../domain/retention';
import { hasUnstorableChar, INVALID_CHARACTER, normalizeText, textLength } from '../../domain/text';
import { ApiError, type ApiFieldError } from '../errors';
import type { PageParams } from '../ports/common';
import { requirePermission } from './authApi';
import { paginate } from './paginate';
import type { MockModerationAction, MockReport, MockReportSnapshot, MockState, MockStore } from './store';

const notFound = (what: string) => new ApiError(404, 'NOT_FOUND', `${what}을(를) 찾을 수 없습니다.`);
const validationFailed = (field: string) =>
  new ApiError(400, 'VALIDATION_FAILED', '요청 값을 확인해 주세요.', { fieldErrors: [{ field, code: 'REQUIRED' }] });
const conflict = (message: string) => new ApiError(409, 'MODERATION_CONFLICT', message);
const invalid = (fieldErrors: ApiFieldError[]) =>
  new ApiError(400, 'MODERATION_INVALID', '입력값을 확인해 주세요.', { fieldErrors });

const byNewest = <T extends { createdAt: string; id: string }>(a: T, b: T) =>
  b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

function snapshotOf(state: MockState, report: MockReport): MockReportSnapshot {
  return state.snapshots.find((s) => s.id === report.snapshotId)!;
}

const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
const addRetention = (iso: string) => new Date(Date.parse(iso) + RETENTION_MS).toISOString();

/** 조치 기록의 보관 기한: 적용 중인 제한은 null, 종료된 제한은 종료 후 90일, 해제 기록은 해제한 제한과 같다. */
function actionRetainUntil(state: MockState, action: MockModerationAction): string | null {
  if (action.actionType === 'restrictVisibility') return action.endedAt ? addRetention(action.endedAt) : null;
  const original = state.moderationActions.find((a) => a.id === action.reversesActionId);
  return original ? actionRetainUntil(state, original) : addRetention(action.createdAt);
}

/** 신고의 실제 파기 시각: 접수 후 90일과 근거로 연결된 조치의 기한 중 늦은 쪽. 적용 중인 제한의 근거면 null */
function reportRetainUntil(state: MockState, report: MockReport): string | null {
  const linked = state.moderationActions.filter((a) => a.reportIds.includes(report.id));
  return latestRetention([addRetention(report.createdAt), ...linked.map((a) => actionRetainUntil(state, a))]);
}

function toReportSummary(state: MockState, report: MockReport): AdminReportSummary {
  const snapshot = snapshotOf(state, report);
  return {
    id: report.id,
    targetType: snapshot.targetType,
    targetId: snapshot.targetId,
    ownerProfileIdAtReport: report.ownerProfileIdAtReport,
    reason: report.reason,
    createdAt: report.createdAt,
    snapshotId: report.snapshotId,
    retainUntil: reportRetainUntil(state, report),
  };
}

function toAction(state: MockState, action: MockModerationAction): ModerationAction {
  const { actorAdminId: _actor, ...rest } = action;
  void _actor;
  return {
    ...rest,
    active: action.actionType === 'restrictVisibility' && !action.endedAt,
    retainUntil: actionRetainUntil(state, action),
  };
}

/** 대상의 현재 소유 프로필과 존재 여부 */
function targetRecord(state: MockState, type: ReportTargetType, targetId: string) {
  if (type === 'profile') {
    const profile = state.members.find((m) => m.id === targetId);
    return profile ? { ownerProfileId: profile.id, version: profile.version, deleted: profile.deleted } : null;
  }
  const content = state.contents.find((c) => c.type === type && c.id === targetId);
  return content
    ? { ownerProfileId: content.ownerProfileId, version: content.version, deleted: content.deleted }
    : null;
}

/** 조회 시점의 대상 미리보기. 원본이 삭제됐거나 구성할 수 없으면 null */
function targetPreview(state: MockState, type: ReportTargetType, targetId: string): TargetPreview {
  if (type === 'profile') {
    const profile = state.members.find((m) => m.id === targetId);
    return profile && !profile.deleted ? { username: profile.username, nickname: profile.nickname } : null;
  }
  const content = state.contents.find((c) => c.type === type && c.id === targetId);
  const place = content && state.places.find((p) => p.id === content.placeId);
  if (!content || content.deleted || !place) return null;
  const placeRef = { id: place.id, name: place.name };
  return type === 'post' ? { place: placeRef } : { place: placeRef, rating: content.rating };
}

/** 정렬 순서: post → profile → review (대상 유형 오름차순) */
const TARGET_TYPE_ORDER: Record<ReportTargetType, number> = { post: 0, profile: 1, review: 2 };

function targetSummaries(state: MockState): ReportTargetSummary[] {
  const groups = new Map<string, { type: ReportTargetType; id: string; reports: MockReport[] }>();
  for (const report of state.reports) {
    const snapshot = snapshotOf(state, report);
    const key = `${snapshot.targetType}:${snapshot.targetId}`;
    const group = groups.get(key) ?? { type: snapshot.targetType, id: snapshot.targetId, reports: [] };
    group.reports.push(report);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => {
    const accounts = new Set(
      group.reports.map(
        (r) => state.members.find((m) => m.id === r.reporterProfileId)?.accountId ?? r.reporterProfileId,
      ),
    );
    const active = state.moderationActions.find(
      (a) =>
        a.targetType === group.type && a.targetId === group.id && a.actionType === 'restrictVisibility' && !a.endedAt,
    );
    return {
      targetType: group.type,
      targetId: group.id,
      targetPreview: targetPreview(state, group.type, group.id),
      reportCount: group.reports.length,
      uniqueReporterAccountCount: accounts.size,
      latestReportedAt: group.reports
        .map((r) => r.createdAt)
        .sort()
        .at(-1)!,
      activeRestrictionId: active?.id ?? null,
      nextPurgeAt:
        group.reports
          .map((r) => reportRetainUntil(state, r))
          .filter((v): v is string => v !== null)
          .sort()[0] ?? null,
    };
  });
}

export function createModerationApi(store: MockStore) {
  const { iso } = store;

  return {
    async listTargets(params: PageParams & { targetType?: ReportTargetType; restricted?: boolean } = {}) {
      await store.respond();
      requirePermission(store, 'reports:read');
      const items = targetSummaries(store.getState())
        .filter((t) => !params.targetType || t.targetType === params.targetType)
        .filter((t) => params.restricted === undefined || (t.activeRestrictionId !== null) === params.restricted)
        // 최근 신고 시각 내림차순 → 대상 유형 오름차순 → 대상 ID 내림차순
        .sort(
          (a, b) =>
            b.latestReportedAt.localeCompare(a.latestReportedAt) ||
            TARGET_TYPE_ORDER[a.targetType] - TARGET_TYPE_ORDER[b.targetType] ||
            b.targetId.localeCompare(a.targetId),
        );
      return paginate(items, params);
    },

    async listReports(params: ReportListParams & PageParams = {}) {
      await store.respond();
      requirePermission(store, 'reports:read');
      const state = store.getState();
      const items = state.reports
        .filter((r) => {
          const snapshot = snapshotOf(state, r);
          if (params.targetType && snapshot.targetType !== params.targetType) return false;
          if (params.targetId && snapshot.targetId !== params.targetId) return false;
          if (params.ownerProfileId && r.ownerProfileIdAtReport !== params.ownerProfileId) return false;
          return true;
        })
        .sort(byNewest)
        .map((r) => toReportSummary(state, r));
      return paginate(items, params, 50);
    },

    async getReport(reportId: string): Promise<AdminReportDetail> {
      await store.respond();
      requirePermission(store, 'reports:read');
      const state = store.getState();
      const report = state.reports.find((r) => r.id === reportId);
      if (!report) throw notFound('신고');
      return {
        ...toReportSummary(state, report),
        reporterProfileId: report.reporterProfileId,
        targetVersion: String(snapshotOf(state, report).version),
        description: report.description,
        actionIds: state.moderationActions.filter((a) => a.reportIds.includes(report.id)).map((a) => a.id),
      };
    },

    async getReportCounts(targetType: ReportTargetType, targetId: string): Promise<ReportSummaryCounts> {
      await store.respond();
      requirePermission(store, 'reports:read');
      const summary = targetSummaries(store.getState()).find(
        (t) => t.targetType === targetType && t.targetId === targetId,
      );
      return {
        targetType,
        targetId,
        reportCount: summary?.reportCount ?? 0,
        uniqueReporterAccountCount: summary?.uniqueReporterAccountCount ?? 0,
      };
    },

    async getSnapshot(snapshotId: string): Promise<ReportSnapshot> {
      await store.respond();
      requirePermission(store, 'reports:read');
      const snapshot = store.getState().snapshots.find((s) => s.id === snapshotId);
      if (!snapshot) throw notFound('증빙');
      return {
        id: snapshot.id,
        targetType: snapshot.targetType,
        targetId: snapshot.targetId,
        version: String(snapshot.version),
        capturedAt: snapshot.capturedAt,
        content: snapshot.content as SnapshotContent,
        // 실제 API의 accessPath는 /report-snapshots/{id}/photos/{photoId}(302 → 서명 URL). mock은 바로 이미지 URL을 준다.
        photos: snapshot.photos.map((p) => ({ id: p.id, accessPath: p.url })),
      };
    },

    async listActions(params: PageParams & { targetType?: ReportTargetType; targetId?: string; activeOnly?: boolean }) {
      await store.respond();
      requirePermission(store, 'reports:read');
      // 조회 조건 오류는 공통 400 VALIDATION_FAILED다(MODERATION_INVALID는 조치 작성 입력 오류).
      if (params.targetId && !params.targetType) throw validationFailed('targetType');
      if (!params.activeOnly && !(params.targetType && params.targetId)) throw validationFailed('targetId');
      const state = store.getState();
      const items = state.moderationActions
        .filter((a) => !params.targetType || a.targetType === params.targetType)
        .filter((a) => !params.targetId || a.targetId === params.targetId)
        .filter((a) => !params.activeOnly || (a.actionType === 'restrictVisibility' && !a.endedAt))
        .sort(byNewest)
        .map((a) => ({
          ...toAction(state, a),
          // activeOnly 조회에는 각 행에 대상 미리보기를 붙인다(근거 신고가 없는 제한 포함).
          ...(params.activeOnly && { targetPreview: targetPreview(state, a.targetType, a.targetId) }),
        }));
      return paginate(items, params, 50);
    },

    /** GET /dashboard/summary: 관리자 홈 운영 집계(SUPERADMIN) */
    async getDashboardSummary(): Promise<DashboardSummary> {
      await store.respond();
      requirePermission(store, 'reports:read');
      const state = store.getState();
      return {
        unrestrictedReportTargetCount: targetSummaries(state).filter((t) => !t.activeRestrictionId).length,
        activeRestrictionCount: state.moderationActions.filter(
          (a) => a.actionType === 'restrictVisibility' && !a.endedAt,
        ).length,
        temporarilyClosedPlaceCount: state.places.filter((p) => p.businessStatus === 'temporarilyClosed').length,
      };
    },

    async createAction(input: CreateModerationActionInput): Promise<ModerationAction> {
      await store.respond();
      const admin = requirePermission(store, 'moderation:write');
      const state = store.getState();
      const target = targetRecord(state, input.targetType, input.targetId);
      if (!target) throw notFound('조치 대상');

      const errors: ApiFieldError[] = [];
      const reason = normalizeText(input.reason ?? '');
      if (hasUnstorableChar(input.reason)) errors.push({ field: 'reason', code: INVALID_CHARACTER });
      else if (!reason) errors.push({ field: 'reason', code: 'REQUIRED' });
      else if (textLength(reason) > MODERATION_REASON_MAX_LENGTH) errors.push({ field: 'reason', code: 'TOO_LONG' });
      const reportIds = [...new Set(input.reportIds ?? [])];
      for (const reportId of reportIds) {
        const report = state.reports.find((r) => r.id === reportId);
        const snapshot = report && snapshotOf(state, report);
        const linkable =
          report &&
          snapshot &&
          canLinkReport(input, {
            targetType: snapshot.targetType,
            targetId: snapshot.targetId,
            ownerProfileIdAtReport: report.ownerProfileIdAtReport,
          });
        if (!linkable) errors.push({ field: 'reportIds', code: 'NOT_LINKABLE' });
      }
      if (errors.length) throw invalid(errors);
      // 해제의 원래 제한 ID 누락은 요청 형식 오류다.
      if (input.actionType === 'releaseVisibility' && !input.reversesActionId)
        throw validationFailed('reversesActionId');

      const active = state.moderationActions.find(
        (a) =>
          a.targetType === input.targetType &&
          a.targetId === input.targetId &&
          a.actionType === 'restrictVisibility' &&
          !a.endedAt,
      );
      const action: MockModerationAction = {
        id: crypto.randomUUID(),
        targetType: input.targetType,
        targetId: input.targetId,
        actionType: input.actionType,
        reason,
        reportIds,
        reversesActionId: null,
        actorAdminId: admin.id,
        createdAt: iso(),
        endedAt: null,
      };

      if (input.actionType === 'restrictVisibility') {
        if (target.deleted) throw conflict('삭제된 대상에는 제한을 걸 수 없습니다.');
        // 활성 제한은 대상별로 최대 하나
        if (active) throw conflict('이미 노출 제한이 적용 중입니다.');
        store.update((draft) => {
          draft.moderationActions.push(action);
        });
        return toAction(store.getState(), action);
      }

      // 해제: 같은 대상의 현재 유효한 제한을 가리켜야 한다.
      const original = state.moderationActions.find((a) => a.id === input.reversesActionId);
      if (
        !original ||
        original.actionType !== 'restrictVisibility' ||
        original.targetType !== input.targetType ||
        original.targetId !== input.targetId
      ) {
        throw invalid([{ field: 'reversesActionId', code: 'NOT_FOUND' }]);
      }
      if (original.endedAt) throw conflict('이미 종료된 제한입니다.');
      action.reversesActionId = original.id;
      // 원래 제한의 종료와 해제 기록을 함께 반영한다.
      store.update((draft) => {
        draft.moderationActions.find((a) => a.id === original.id)!.endedAt = action.createdAt;
        draft.moderationActions.push(action);
      });
      return toAction(store.getState(), action);
    },
  };
}
