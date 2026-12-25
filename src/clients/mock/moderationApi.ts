import {
  MODERATION_REASON_MAX_LENGTH,
  REPORT_TARGET_TYPES,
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
import { hasUnstorableChar, UNSTORABLE_CHAR_CODE, normalizeText, textLength } from '../../domain/text';
import { ApiError, type ApiFieldError } from '../errors';
import type { PageParams } from '../ports/common';
import { requirePermission } from './authSession';
import { paginate } from './paginate';
import type { MockModerationAction, MockReport, MockReportSnapshot, MockState, MockStore } from './store';

const notFound = (what: string) => new ApiError(404, 'NOT_FOUND', `${what}을(를) 찾을 수 없습니다.`);

/** 증빙 조회 응답. 사진은 관리 API 기준 상대 경로(accessPath)로 준다. */
export type ReportSnapshotResponse = Omit<ReportSnapshot, 'photos'> & { photos: { id: string; accessPath: string }[] };

export const snapshotPhotoPath = (snapshotId: string, photoId: string) =>
  `/report-snapshots/${snapshotId}/photos/${photoId}`;

/** 참조하는 신고 중 보관 중인 신고가 하나 이상 있는 증빙만 열 수 있다. 아니면 404. */
function viewableSnapshot(state: MockState, snapshotId: string, now: number): MockReportSnapshot {
  const snapshot = state.snapshots.find((s) => s.id === snapshotId);
  if (!snapshot || !retainedReports(state, now).some((r) => r.snapshotId === snapshotId)) {
    throw notFound('증빙');
  }
  return snapshot;
}
/** 요청 형식 오류. fieldErrors는 생략한다. */
const validationFailed = () => new ApiError(400, 'VALIDATION_FAILED', '요청 값을 확인해 주세요.');
const ACTION_TYPES: readonly string[] = ['restrictVisibility', 'releaseVisibility'];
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

/** 적용 중인 제한: 종료되지 않은 노출 제한 */
const isActiveRestriction = (action: MockModerationAction) =>
  action.actionType === 'restrictVisibility' && !action.endedAt;

/** 대상의 적용 중인 제한(대상별 최대 하나) */
export function findActiveRestriction(state: MockState, targetType: string, targetId: string) {
  return state.moderationActions.find(
    (a) => a.targetType === targetType && a.targetId === targetId && isActiveRestriction(a),
  );
}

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

/**
 * 보관 중인지 (design/api/admin.md#신고와-조치의-보관-기한)
 * 기한이 null이면 계속 보관 중, 날짜가 있으면 그 시각이 기준 시각보다 늦을 때만 보관 중이다.
 * 만료된 기록은 파기 전에도 목록·상세·집계·조치 이력·근거 선택에서 뺀다.
 */
const isRetained = (retainUntil: string | null, now: number) => retainUntil === null || Date.parse(retainUntil) > now;

function retainedReports(state: MockState, now: number): MockReport[] {
  return state.reports.filter((r) => isRetained(reportRetainUntil(state, r), now));
}

function isActionRetained(state: MockState, action: MockModerationAction, now: number): boolean {
  return isRetained(actionRetainUntil(state, action), now);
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
    active: isActiveRestriction(action),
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

function targetSummaries(state: MockState, now: number): ReportTargetSummary[] {
  const groups = new Map<string, { type: ReportTargetType; id: string; reports: MockReport[] }>();
  for (const report of retainedReports(state, now)) {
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
    const active = findActiveRestriction(state, group.type, group.id);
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
  const { iso, now } = store;

  return {
    async listTargets(params: PageParams & { targetType?: ReportTargetType; restricted?: boolean } = {}) {
      await store.respond();
      requirePermission(store, 'reports:read');
      const items = targetSummaries(store.getState(), now())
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
      const items = retainedReports(state, now())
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
      const report = retainedReports(state, now()).find((r) => r.id === reportId);
      if (!report) throw notFound('신고');
      return {
        ...toReportSummary(state, report),
        reporterProfileId: report.reporterProfileId,
        targetVersion: String(snapshotOf(state, report).version),
        description: report.description,
        actionIds: state.moderationActions
          .filter((a) => a.reportIds.includes(report.id) && isActionRetained(state, a, now()))
          .map((a) => a.id),
      };
    },

    async getReportCounts(targetType: ReportTargetType, targetId: string): Promise<ReportSummaryCounts> {
      await store.respond();
      requirePermission(store, 'reports:read');
      const summary = targetSummaries(store.getState(), now()).find(
        (t) => t.targetType === targetType && t.targetId === targetId,
      );
      return {
        targetType,
        targetId,
        reportCount: summary?.reportCount ?? 0,
        uniqueReporterAccountCount: summary?.uniqueReporterAccountCount ?? 0,
      };
    },

    async getSnapshot(snapshotId: string): Promise<ReportSnapshotResponse> {
      await store.respond();
      requirePermission(store, 'reports:read');
      const snapshot = viewableSnapshot(store.getState(), snapshotId, now());
      return {
        id: snapshot.id,
        targetType: snapshot.targetType,
        targetId: snapshot.targetId,
        version: String(snapshot.version),
        capturedAt: snapshot.capturedAt,
        content: snapshot.content as SnapshotContent,
        photos: snapshot.photos.map((p) => ({ id: p.id, accessPath: snapshotPhotoPath(snapshot.id, p.id) })),
      };
    },

    /**
     * GET /report-snapshots/{snapshotId}/photos/{photoId}
     * 실제 API는 302와 Location(최대 2분 서명 URL)을 준다. mock은 Location에 담길 이미지 주소를 돌려준다.
     * 증빙 조회와 같은 보관 조건을 적용하고, 그 증빙에 없는 사진이면 404다.
     */
    async getSnapshotPhoto(snapshotId: string, photoId: string): Promise<{ location: string }> {
      await store.respond();
      requirePermission(store, 'reports:read');
      const photo = viewableSnapshot(store.getState(), snapshotId, now()).photos.find((p) => p.id === photoId);
      if (!photo) throw notFound('증빙 사진');
      return { location: photo.url };
    },

    async listActions(params: PageParams & { targetType?: ReportTargetType; targetId?: string; activeOnly?: boolean }) {
      await store.respond();
      requirePermission(store, 'reports:read');
      // 조회 조건 오류는 공통 400 VALIDATION_FAILED다(MODERATION_INVALID는 조치 작성 입력 오류).
      // targetId만 보내면 항상 400, 전체 이력은 대상 유형과 ID가 모두 필요하다.
      if (params.targetId && !params.targetType) throw validationFailed();
      if (!params.activeOnly && !(params.targetType && params.targetId)) throw validationFailed();
      const state = store.getState();
      const items = state.moderationActions
        .filter((a) => isActionRetained(state, a, now()))
        .filter((a) => !params.targetType || a.targetType === params.targetType)
        .filter((a) => !params.targetId || a.targetId === params.targetId)
        .filter((a) => !params.activeOnly || isActiveRestriction(a))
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
        unrestrictedReportTargetCount: targetSummaries(state, now()).filter((t) => !t.activeRestrictionId).length,
        activeRestrictionCount: state.moderationActions.filter(isActiveRestriction).length,
        temporarilyClosedPlaceCount: state.places.filter((p) => p.businessStatus === 'temporarilyClosed').length,
      };
    },

    async createAction(input: CreateModerationActionInput): Promise<ModerationAction> {
      await store.respond();
      const admin = requirePermission(store, 'moderation:write');
      const state = store.getState();
      const errors: ApiFieldError[] = [];
      // 허용 목록 밖의 문자열은 UNSUPPORTED_VALUE (design/api/admin.md#노출-제한-또는-해제-기록)
      const typeSupported = (REPORT_TARGET_TYPES as readonly string[]).includes(input.targetType);
      if (!typeSupported) errors.push({ field: 'targetType', code: 'UNSUPPORTED_VALUE' });
      if (!ACTION_TYPES.includes(input.actionType)) errors.push({ field: 'actionType', code: 'UNSUPPORTED_VALUE' });
      const release = input.actionType === 'releaseVisibility';
      if (input.actionType === 'restrictVisibility' && input.reversesActionId !== undefined) {
        errors.push({ field: 'reversesActionId', code: 'NOT_ALLOWED' });
      }
      if (release && input.reversesActionId === undefined) errors.push({ field: 'reversesActionId', code: 'REQUIRED' });

      const reason = normalizeText(input.reason ?? '');
      if (hasUnstorableChar(input.reason)) errors.push({ field: 'reason', code: UNSTORABLE_CHAR_CODE });
      else if (!reason) errors.push({ field: 'reason', code: 'REQUIRED' });
      else if (textLength(reason) > MODERATION_REASON_MAX_LENGTH) errors.push({ field: 'reason', code: 'TOO_LONG' });
      // 같은 UUID는 한 번만 검증·연결한다. 새 조치를 기록하기 전 기준으로 보관 중인 신고만 연결할 수 있다.
      const reportIds = [...new Set(input.reportIds ?? [])];
      const linkableReports = retainedReports(state, now());
      for (const reportId of typeSupported ? reportIds : []) {
        const report = linkableReports.find((r) => r.id === reportId);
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

      // 해제: 원래 제한 ID가 같은 대상의 제한을 가리켜야 한다.
      const original =
        release && input.reversesActionId !== undefined
          ? state.moderationActions.find((a) => a.id === input.reversesActionId)
          : undefined;
      if (
        release &&
        input.reversesActionId !== undefined &&
        (!original ||
          original.actionType !== 'restrictVisibility' ||
          original.targetType !== input.targetType ||
          original.targetId !== input.targetId)
      ) {
        errors.push({ field: 'reversesActionId', code: 'NOT_FOUND' });
      }
      if (errors.length) throw invalid(errors);
      const target = targetRecord(state, input.targetType, input.targetId);

      const active = findActiveRestriction(state, input.targetType, input.targetId);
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

      if (!release) {
        // 삭제된 대상과 생성된 적이 없는 대상은 같은 충돌 응답이다.
        if (!target || target.deleted) throw conflict('현재 존재하지 않는 대상에는 제한을 걸 수 없습니다.');
        // 활성 제한은 대상별로 최대 하나
        if (active) throw conflict('이미 노출 제한이 적용 중입니다.');
        store.update((draft) => {
          draft.moderationActions.push(action);
        });
        return toAction(store.getState(), action);
      }

      if (!original || original.endedAt) throw conflict('이미 종료된 제한입니다.');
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
