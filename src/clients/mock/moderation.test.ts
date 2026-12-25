import { describe, expect, it } from 'vitest';
import { ApiError } from '../errors';
import { MOCK_PASSWORD, createMockBackend } from './mockBackend';

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('실패해야 합니다');
    },
    (error: ApiError) => error,
  );

async function signedIn(email = 'super@plasurf.test') {
  const backend = createMockBackend();
  await backend.auth.login({ email, password: MOCK_PASSWORD });
  return backend;
}

const target = (backend: Awaited<ReturnType<typeof signedIn>>, username: string) =>
  backend.getState().members.find((m) => m.username === username)!.id;

describe('mock 대상별 신고 목록', () => {
  it('대상별로 묶고 최근 신고 시각 → 대상 유형 → 대상 ID 순으로 정렬한다', async () => {
    const backend = await signedIn();
    const { items } = await backend.moderation.listTargets();
    const order = { post: 0, profile: 1, review: 2 } as const;
    const sorted = [...items].sort(
      (a, b) =>
        b.latestReportedAt.localeCompare(a.latestReportedAt) ||
        order[a.targetType] - order[b.targetType] ||
        b.targetId.localeCompare(a.targetId),
    );
    expect(items).toEqual(sorted);
  });

  it('미리보기는 대상 유형별 현재 정보: 프로필은 사용자명·닉네임, 게시글·리뷰는 장소(리뷰는 별점)', async () => {
    const backend = await signedIn();
    const { items } = await backend.moderation.listTargets({ limit: 100 });
    for (const t of items.filter((i) => i.targetPreview)) {
      if (t.targetType === 'profile')
        expect(t.targetPreview).toEqual({ username: expect.any(String), nickname: expect.anything() });
      if (t.targetType === 'post')
        expect(t.targetPreview).toEqual({ place: { id: expect.any(String), name: expect.any(String) } });
      if (t.targetType === 'review') expect(Object.keys(t.targetPreview!).sort()).toEqual(['place', 'rating']);
    }
  });

  it('원본이 삭제된 대상은 미리보기가 null', async () => {
    const backend = await signedIn();
    const deleted = backend.getState().contents.find((c) => c.deleted);
    if (!deleted) return;
    const { items } = await backend.moderation.listTargets({ limit: 100 });
    expect(items.find((t) => t.targetId === deleted.id)?.targetPreview).toBeNull();
  });

  it('같은 계정의 여러 프로필은 고유 신고 계정 수에 한 번만 들어간다', async () => {
    const backend = await signedIn();
    const spam = target(backend, 'daily.deal');
    const counts = await backend.moderation.getReportCounts('profile', spam);
    expect(counts).toMatchObject({ reportCount: 4, uniqueReporterAccountCount: 3 });
  });

  it('제한 여부로 거른다', async () => {
    const backend = await signedIn();
    const restricted = await backend.moderation.listTargets({ restricted: true });
    expect(restricted.items.map((t) => t.targetPreview)).toEqual([{ username: 'daily.deal', nickname: '오늘의특가' }]);
  });

  it('작성 프로필로 신고를 거른다', async () => {
    const backend = await signedIn();
    const spam = target(backend, 'daily.deal');
    const owned = await backend.moderation.listReports({ ownerProfileId: spam });
    expect(new Set(owned.items.map((r) => r.targetType))).toEqual(new Set(['profile', 'post', 'review']));
  });

  it('신고 상세에 연결된 조치 ID가 있다', async () => {
    const backend = await signedIn();
    const spam = target(backend, 'daily.deal');
    const [first] = (await backend.moderation.listReports({ targetType: 'profile', targetId: spam })).items.slice(-1);
    const detail = await backend.moderation.getReport(first!.id);
    expect(detail.actionIds).toHaveLength(1);
  });
});

describe('mock 노출 제한·해제', () => {
  it('제한하면 활성 제한이 생기고, 같은 대상에 다시 제한하면 409', async () => {
    const backend = await signedIn();
    const fake = target(backend, 'plasurf.official');
    const reports = await backend.moderation.listReports({ targetType: 'profile', targetId: fake });
    const action = await backend.moderation.createAction({
      targetType: 'profile',
      targetId: fake,
      actionType: 'restrictVisibility',
      reason: '공식 계정 사칭',
      reportIds: [reports.items[0]!.id],
    });
    expect(action).toMatchObject({ active: true, reportIds: [reports.items[0]!.id] });
    const again = await failure(
      backend.moderation.createAction({
        targetType: 'profile',
        targetId: fake,
        actionType: 'restrictVisibility',
        reason: '중복',
      }),
    );
    expect([again.status, again.code]).toEqual([409, 'MODERATION_CONFLICT']);
  });

  it('해제는 원래 제한을 종료하고, 이미 종료된 제한 해제는 409', async () => {
    const backend = await signedIn();
    const spam = target(backend, 'daily.deal');
    const [active] = (await backend.moderation.listActions({ activeOnly: true })).items;
    const release = await backend.moderation.createAction({
      targetType: 'profile',
      targetId: spam,
      actionType: 'releaseVisibility',
      reason: '재검토',
      reversesActionId: active!.id,
    });
    expect(release.reversesActionId).toBe(active!.id);
    const history = await backend.moderation.listActions({ targetType: 'profile', targetId: spam });
    expect(history.items.find((a) => a.id === active!.id)).toMatchObject({ active: false });
    expect(history.items[0]!.id).toBe(release.id);
    const again = await failure(
      backend.moderation.createAction({
        targetType: 'profile',
        targetId: spam,
        actionType: 'releaseVisibility',
        reason: '다시',
        reversesActionId: active!.id,
      }),
    );
    expect(again.status).toBe(409);
  });

  it('프로필 조치에는 그 프로필이 쓴 콘텐츠의 신고도 근거로 쓸 수 있지만, 다른 대상의 신고는 안 된다', async () => {
    const backend = await signedIn();
    const fake = target(backend, 'plasurf.official');
    const spam = target(backend, 'daily.deal');
    const spamOwned = await backend.moderation.listReports({ ownerProfileId: spam });
    const error = await failure(
      backend.moderation.createAction({
        targetType: 'profile',
        targetId: fake,
        actionType: 'restrictVisibility',
        reason: '근거 확인',
        reportIds: [spamOwned.items[0]!.id],
      }),
    );
    expect(error.fieldErrors).toContainEqual({ field: 'reportIds', code: 'NOT_LINKABLE' });
  });

  it('판단 근거는 필수이고 1,000자 이하', async () => {
    const backend = await signedIn();
    const fake = target(backend, 'plasurf.official');
    const base = { targetType: 'profile' as const, targetId: fake, actionType: 'restrictVisibility' as const };
    expect((await failure(backend.moderation.createAction({ ...base, reason: '   ' }))).fieldErrors).toContainEqual({
      field: 'reason',
      code: 'REQUIRED',
    });
    expect(
      (await failure(backend.moderation.createAction({ ...base, reason: '가'.repeat(1001) }))).fieldErrors,
    ).toContainEqual({
      field: 'reason',
      code: 'TOO_LONG',
    });
  });

  it('판단 근거에 저장할 수 없는 문자가 있으면 거절한다', async () => {
    const backend = await signedIn();
    const fake = target(backend, 'plasurf.official');
    const error = await failure(
      backend.moderation.createAction({
        targetType: 'profile',
        targetId: fake,
        actionType: 'restrictVisibility',
        reason: '사칭 \uD83D',
      }),
    );
    expect(error.code).toBe('MODERATION_INVALID');
    expect(error.fieldErrors).toContainEqual({ field: 'reason', code: 'INVALID_CHARACTER' });
  });

  it('이력 조회는 대상이 필요하고, activeOnly면 생략할 수 있다', async () => {
    const backend = await signedIn();
    expect((await failure(backend.moderation.listActions({}))).status).toBe(400);
    expect((await backend.moderation.listActions({ activeOnly: true })).items).toHaveLength(1);
  });

  it('OWNER만 가진 관리자는 신고를 볼 수 없다', async () => {
    const backend = createMockBackend();
    const { admin } = await backend.auth.login({ email: 'owner@plasurf.test', password: MOCK_PASSWORD });
    backend.dev.setRole(admin.id, 'SUPERADMIN', false);
    expect((await failure(backend.moderation.listTargets())).status).toBe(403);
  });
});

describe('mock 조치 작성 오류', () => {
  type Input = Parameters<Awaited<ReturnType<typeof signedIn>>['moderation']['createAction']>[0];

  it('없거나 삭제된 대상의 제한은 409 MODERATION_CONFLICT', async () => {
    const backend = await signedIn();
    const missing = await failure(
      backend.moderation.createAction({
        targetType: 'post',
        targetId: '00000000-0000-4000-8000-00000000ffff',
        actionType: 'restrictVisibility',
        reason: '확인',
      }),
    );
    expect([missing.status, missing.code]).toEqual([409, 'MODERATION_CONFLICT']);
  });

  it('해제에 원래 제한 ID가 없으면 REQUIRED, 제한에 넣으면 NOT_ALLOWED', async () => {
    const backend = await signedIn();
    const spam = target(backend, 'daily.deal');
    const [active] = (await backend.moderation.listActions({ activeOnly: true })).items;
    const required = await failure(
      backend.moderation.createAction({
        targetType: 'profile',
        targetId: spam,
        actionType: 'releaseVisibility',
        reason: '재검토',
      }),
    );
    expect([required.status, required.code, required.fieldErrors]).toEqual([
      400,
      'MODERATION_INVALID',
      [{ field: 'reversesActionId', code: 'REQUIRED' }],
    ]);
    const notAllowed = await failure(
      backend.moderation.createAction({
        targetType: 'profile',
        targetId: target(backend, 'plasurf.official'),
        actionType: 'restrictVisibility',
        reason: '사칭',
        reversesActionId: active!.id,
      }),
    );
    expect(notAllowed.fieldErrors).toEqual([{ field: 'reversesActionId', code: 'NOT_ALLOWED' }]);
  });

  it('허용하지 않는 대상 유형·조치 유형은 UNSUPPORTED_VALUE', async () => {
    const backend = await signedIn();
    const error = await failure(
      backend.moderation.createAction({
        targetType: 'place',
        targetId: target(backend, 'plasurf.official'),
        actionType: 'delete',
        reason: '확인',
      } as unknown as Input),
    );
    expect([error.code, error.fieldErrors]).toEqual([
      'MODERATION_INVALID',
      [
        { field: 'targetType', code: 'UNSUPPORTED_VALUE' },
        { field: 'actionType', code: 'UNSUPPORTED_VALUE' },
      ],
    ]);
  });

  it('조치 이력 조회 조건 오류는 fieldErrors가 없다', async () => {
    const backend = await signedIn();
    const error = await failure(backend.moderation.listActions({ targetId: target(backend, 'daily.deal') }));
    expect([error.code, error.fieldErrors]).toEqual(['VALIDATION_FAILED', []]);
    const both = await failure(backend.moderation.listActions({ activeOnly: true, targetId: 'x' }));
    expect(both.code).toBe('VALIDATION_FAILED');
  });
});

describe('mock 신고 증빙 사진', () => {
  /** 사진 2장이 있는 증빙 */
  const withPhotos = (backend: Awaited<ReturnType<typeof signedIn>>) =>
    backend.getState().snapshots.find((s) => s.photos.length === 2)!;

  it('증빙 조회는 표시 순서대로 문서 형식의 accessPath를 준다', async () => {
    const backend = await signedIn();
    const stored = withPhotos(backend);
    const snapshot = await backend.moderation.getSnapshot(stored.id);
    expect(snapshot.photos).toEqual(
      stored.photos.map((p) => ({ id: p.id, accessPath: `/report-snapshots/${stored.id}/photos/${p.id}` })),
    );
  });

  it('사진 열람은 이미지 주소를 주고, 그 증빙에 없는 사진이나 기한이 지난 증빙은 404', async () => {
    let now = Date.now();
    const backend = createMockBackend({ now: () => now });
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    const stored = withPhotos(backend);
    const other = backend.getState().snapshots.find((s) => s.id !== stored.id && s.photos.length > 0)!;
    expect(await backend.moderation.getSnapshotPhoto(stored.id, stored.photos[0]!.id)).toEqual({
      location: stored.photos[0]!.url,
    });
    expect((await failure(backend.moderation.getSnapshotPhoto(stored.id, other.photos[0]!.id))).status).toBe(404);

    const { items } = await backend.moderation.listReports({
      targetType: stored.targetType,
      targetId: stored.targetId,
      limit: 100,
    });
    const retainUntil = items.filter((r) => r.snapshotId === stored.id).map((r) => r.retainUntil);
    expect(retainUntil.length).toBeGreaterThan(0);
    now = Math.max(...retainUntil.map((t) => Date.parse(t!))) + 1;
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    expect((await failure(backend.moderation.getSnapshotPhoto(stored.id, stored.photos[0]!.id))).status).toBe(404);
  });
});

describe('mock 보관 기한이 지난 기록', () => {
  const DAY = 24 * 60 * 60 * 1000;

  it('기한이 지난 신고는 파기 전에도 목록·상세·수·증빙·근거 선택에서 뺀다', async () => {
    let now = Date.now();
    const backend = createMockBackend({ now: () => now });
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    const fake = target(backend, 'plasurf.official');
    const [report] = (await backend.moderation.listReports({ targetType: 'profile', targetId: fake })).items;
    const before = await backend.moderation.getDashboardSummary();

    now = Date.parse(report!.retainUntil!) + 1;
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    const reports = await backend.moderation.listReports({ targetType: 'profile', targetId: fake });
    expect(reports.items.some((r) => r.id === report!.id)).toBe(false);
    expect((await failure(backend.moderation.getReport(report!.id))).status).toBe(404);
    expect((await failure(backend.moderation.getSnapshot(report!.snapshotId))).status).toBe(404);
    const counts = await backend.moderation.getReportCounts('profile', fake);
    expect(counts.reportCount).toBe(reports.items.length);
    const after = await backend.moderation.getDashboardSummary();
    expect(after.unrestrictedReportTargetCount).toBeLessThanOrEqual(before.unrestrictedReportTargetCount);
    const link = await failure(
      backend.moderation.createAction({
        targetType: 'profile',
        targetId: fake,
        actionType: 'restrictVisibility',
        reason: '사칭',
        reportIds: [report!.id],
      }),
    );
    expect(link.fieldErrors).toEqual([{ field: 'reportIds', code: 'NOT_LINKABLE' }]);
  });

  it('기한이 지난 조치는 이력에서 빼고, 적용 중인 제한은 남긴다', async () => {
    let now = Date.now();
    const backend = createMockBackend({ now: () => now });
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    const rude = backend
      .getState()
      .contents.find((c) => c.type === 'review' && c.ownerProfileId === target(backend, 'angry.foodie'))!;
    const history = (await backend.moderation.listActions({ targetType: 'review', targetId: rude.id })).items;
    const ended = history.find((a) => a.actionType === 'restrictVisibility')!;
    const activeBefore = (await backend.moderation.listActions({ activeOnly: true })).items.length;

    now = Date.parse(ended.retainUntil!) + DAY;
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    const later = (await backend.moderation.listActions({ targetType: 'review', targetId: rude.id })).items;
    expect(later).toEqual([]);
    expect((await backend.moderation.listActions({ activeOnly: true })).items).toHaveLength(activeBefore);
  });
});

describe('mock 보관 기한', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

  it('신고는 접수 후 90일', async () => {
    const backend = await signedIn();
    const fake = target(backend, 'plasurf.official');
    const [report] = (await backend.moderation.listReports({ targetType: 'profile', targetId: fake })).items;
    expect(days(report!.createdAt, report!.retainUntil!)).toBe(90);
  });

  it('적용 중인 제한의 근거 신고는 기한이 정해지지 않는다(null)', async () => {
    const backend = await signedIn();
    const [active] = (await backend.moderation.listActions({ activeOnly: true })).items;
    expect(active!.retainUntil).toBeNull();
    const linked = await backend.moderation.getReport(active!.reportIds[0]!);
    expect(linked.retainUntil).toBeNull();
  });

  it('종료된 제한의 근거 신고는 제한 종료 후 90일까지 늘어나고, 해제 기록도 같은 기한', async () => {
    const backend = await signedIn();
    const rude = backend
      .getState()
      .contents.find((c) => c.type === 'review' && c.ownerProfileId === target(backend, 'angry.foodie'))!;
    const history = (await backend.moderation.listActions({ targetType: 'review', targetId: rude.id })).items;
    const restrict = history.find((a) => a.actionType === 'restrictVisibility')!;
    const release = history.find((a) => a.actionType === 'releaseVisibility')!;
    expect(days(restrict.endedAt!, restrict.retainUntil!)).toBe(90);
    expect(release.retainUntil).toBe(restrict.retainUntil);

    const linked = await backend.moderation.getReport(restrict.reportIds[0]!);
    expect(linked.retainUntil).toBe(restrict.retainUntil);
    expect(days(linked.createdAt, linked.retainUntil!)).toBeGreaterThan(90);
  });

  it('대상의 다음 파기 시각은 가장 먼저 파기될 신고 기준', async () => {
    const backend = await signedIn();
    const { items } = await backend.moderation.listTargets({ limit: 100 });
    const old = items.find((t) => t.nextPurgeAt)!;
    const reports = (await backend.moderation.listReports({ targetType: old.targetType, targetId: old.targetId }))
      .items;
    expect(old.nextPurgeAt).toBe(reports.map((r) => r.retainUntil!).sort()[0]);
  });
});

describe('mock 신고 목록·조치 이력 (OpenAPI 계약)', () => {
  it('신고 요약에 신고 당시 소유 프로필을 주고, ownerProfileId로 그 프로필과 작성 콘텐츠의 신고를 찾는다', async () => {
    const backend = await signedIn();
    const { items } = await backend.moderation.listReports();
    expect(items.every((r) => typeof r.ownerProfileIdAtReport === 'string')).toBe(true);
    const owner = items.find((r) => r.targetType !== 'profile')!.ownerProfileIdAtReport;
    const owned = (await backend.moderation.listReports({ ownerProfileId: owner })).items;
    expect(owned.length).toBeGreaterThan(0);
    expect(owned.every((r) => r.ownerProfileIdAtReport === owner)).toBe(true);
  });

  it('신고 목록은 접수 시각 → ID 내림차순', async () => {
    const backend = await signedIn();
    const { items } = await backend.moderation.listReports();
    const sorted = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    expect(items.map((r) => r.id)).toEqual(sorted.map((r) => r.id));
  });

  it('조치 이력의 조회 조건 오류는 400 VALIDATION_FAILED', async () => {
    const backend = await signedIn();
    const error = await failure(backend.moderation.listActions({ targetId: 'x' }));
    expect([error.status, error.code]).toEqual([400, 'VALIDATION_FAILED']);
    expect((await failure(backend.moderation.listActions({}))).code).toBe('VALIDATION_FAILED');
  });
});

describe('mock 활성 제한 미리보기·홈 요약', () => {
  it('activeOnly 조회에만 대상 미리보기를 붙인다', async () => {
    const backend = await signedIn();
    const active = (await backend.moderation.listActions({ activeOnly: true })).items;
    expect(active.length).toBeGreaterThan(0);
    expect(active.every((a) => 'targetPreview' in a)).toBe(true);
    const spam = target(backend, 'daily.deal');
    const history = (await backend.moderation.listActions({ targetType: 'profile', targetId: spam })).items;
    expect(history.some((a) => 'targetPreview' in a)).toBe(false);
  });

  it('홈 요약은 대상별 목록·활성 제한·휴업 장소와 같은 범위로 센다', async () => {
    const backend = await signedIn();
    const summary = await backend.moderation.getDashboardSummary();
    const unrestricted = (await backend.moderation.listTargets({ restricted: false, limit: 100 })).items.length;
    const active = (await backend.moderation.listActions({ activeOnly: true, limit: 100 })).items.length;
    const closed = (await backend.places.search({ businessStatus: 'temporarilyClosed', limit: 100 })).items.length;
    expect(summary).toEqual({
      unrestrictedReportTargetCount: unrestricted,
      activeRestrictionCount: active,
      temporarilyClosedPlaceCount: closed,
    });
  });
});
