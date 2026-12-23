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

async function as(email: string, now?: () => number) {
  const backend = createMockBackend({ now });
  await backend.auth.login({ email, password: MOCK_PASSWORD });
  const ids = Object.fromEntries(backend.getState().admins.map((a) => [a.email.split('@')[0], a.id]));
  return { backend, ids: ids as Record<'owner' | 'super' | 'invited', string> };
}

describe('mock 관리자 초대', () => {
  it('초대하면 INVITED 계정과 링크·메일이 생긴다', async () => {
    const { backend } = await as('super@plasurf.test');
    const before = backend.getState().outbox.length;
    const account = await backend.adminAccounts.invite({ email: ' New@Plasurf.test ', roleCodes: ['SUPERADMIN'] });
    expect(account).toMatchObject({ email: 'new@plasurf.test', status: 'invited', roleCodes: ['SUPERADMIN'] });
    // 링크는 발송 접수가 확인된 뒤에 활성화된다.
    expect(account.invitation).toBeNull();
    expect(account.invitationDelivery?.status).toBe('pending');
    expect(backend.getState().outbox.length).toBe(before + 1);
  });

  it('이메일 중복은 대소문자 무관 409, OWNER는 초대 역할로 줄 수 없다', async () => {
    const { backend } = await as('super@plasurf.test');
    const empty = await failure(backend.adminAccounts.invite({ email: 'x@plasurf.test', roleCodes: [] }));
    expect([empty.status, empty.code, empty.fieldErrors]).toEqual([
      400,
      'ADMIN_INVALID',
      [{ field: 'roleCodes', code: 'REQUIRED' }],
    ]);
    const before = backend.getState().outbox.length;
    const dup = await failure(backend.adminAccounts.invite({ email: 'SUPER@plasurf.test', roleCodes: ['SUPERADMIN'] }));
    expect([dup.status, dup.code]).toEqual([409, 'ADMIN_EMAIL_IN_USE']);
    expect(backend.getState().outbox.length).toBe(before); // 추가 발송 없음
    const owner = await failure(backend.adminAccounts.invite({ email: 'x@plasurf.test', roleCodes: ['OWNER'] }));
    expect(owner.fieldErrors).toContainEqual({ field: 'roleCodes', code: 'UNSUPPORTED_VALUE' });
    const twice = await failure(
      backend.adminAccounts.invite({ email: 'y@plasurf.test', roleCodes: ['SUPERADMIN', 'SUPERADMIN'] }),
    );
    expect([twice.code, twice.fieldErrors]).toEqual(['ADMIN_INVALID', [{ field: 'roleCodes', code: 'DUPLICATE' }]]);
  });

  it('이메일 형식 오류는 400 VALIDATION_FAILED, 역할 오류만 ADMIN_INVALID', async () => {
    const { backend } = await as('super@plasurf.test');
    const error = await failure(backend.adminAccounts.invite({ email: 'not-an-email', roleCodes: ['SUPERADMIN'] }));
    // VALIDATION_FAILED는 fieldErrors를 생략한다.
    expect([error.status, error.code, error.fieldErrors]).toEqual([400, 'VALIDATION_FAILED', []]);
  });

  it('발송 상태는 pending에서 accepted·failed·unknown으로 확정된다', async () => {
    let now = Date.now();
    const { backend } = await as('super@plasurf.test', () => now);
    const statusOf = async (id: string) =>
      (await backend.adminAccounts.list()).items.find((a) => a.id === id)!.invitationDelivery?.status;

    const ok = await backend.adminAccounts.invite({ email: 'a@plasurf.test', roleCodes: ['SUPERADMIN'] });
    backend.dev.setEmailDeliveryOutcome('failed');
    const bad = await backend.adminAccounts.invite({ email: 'b@plasurf.test', roleCodes: ['SUPERADMIN'] });
    backend.dev.setEmailDeliveryOutcome('unknown');
    const unknown = await backend.adminAccounts.invite({ email: 'c@plasurf.test', roleCodes: ['SUPERADMIN'] });
    expect(await statusOf(ok.id)).toBe('pending');

    now += 10_000;
    expect([await statusOf(ok.id), await statusOf(bad.id), await statusOf(unknown.id)]).toEqual([
      'accepted',
      'failed',
      'unknown',
    ]);
  });

  it('메일 발송이 실패해도 계정은 남고, 재발급은 202 { invitationDelivery }', async () => {
    const { backend } = await as('super@plasurf.test');
    backend.dev.setEmailDeliveryOutcome('failed');
    const account = await backend.adminAccounts.invite({ email: 'n@plasurf.test', roleCodes: ['SUPERADMIN'] });
    expect((await backend.adminAccounts.list()).items.some((a) => a.id === account.id)).toBe(true);
    backend.dev.setEmailDeliveryOutcome('accepted');
    const result = await backend.adminAccounts.reissueInvitation(account.id);
    expect(result).toEqual({ invitationDelivery: { status: 'pending', updatedAt: expect.any(String) } });
  });

  it('목록은 등록 시각 내림차순, 같으면 ID 내림차순이다', async () => {
    const { backend } = await as('super@plasurf.test');
    const items = (await backend.adminAccounts.list()).items;
    const sorted = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    expect(items.map((a) => a.id)).toEqual(sorted.map((a) => a.id));
    const added = await backend.adminAccounts.invite({ email: 'new@plasurf.test', roleCodes: ['SUPERADMIN'] });
    expect((await backend.adminAccounts.list()).items[0]?.id).toBe(added.id);
  });

  it('활성 계정에는 재발급하지 않는다', async () => {
    const { backend, ids } = await as('super@plasurf.test');
    expect((await failure(backend.adminAccounts.reissueInvitation(ids.owner))).code).toBe('ADMIN_NOT_INVITED');
  });

  it('재발급하면 새 링크의 접수가 확인될 때 이전 링크가 폐기된다', async () => {
    let now = Date.now();
    const { backend, ids } = await as('owner@plasurf.test', () => now);
    const old = backend.getState().tokens.find((t) => t.adminId === ids.invited)!;
    await backend.adminAccounts.reissueInvitation(ids.invited);
    // 접수 확인 전에는 이전 링크가 그대로 표시·사용 가능하다.
    expect((await backend.adminAccounts.get(ids.invited)).invitation?.issuedAt).toBe(old.issuedAt);
    await backend.auth.validateLink({ purpose: 'invitation', token: old.token });

    now += 10_000;
    const after = await backend.adminAccounts.get(ids.invited);
    expect(after.invitation?.issuedAt).not.toBe(old.issuedAt);
    expect(Date.parse(after.invitation!.expiresAt) - Date.parse(after.invitation!.issuedAt)).toBe(
      24 * 60 * 60 * 1000 + 2_000, // 발급 2초 뒤 접수 확인, 그로부터 24시간
    );
    expect(
      (await failure(backend.auth.acceptInvitation({ token: old.token, password: 'a long enough password' }))).code,
    ).toBe('LINK_INVALID');
  });
});

describe('mock 초대 링크 활성화 (발송 접수 확인 후)', () => {
  const PASSWORD = 'a long enough password';
  const newest = (backend: Awaited<ReturnType<typeof as>>['backend'], adminId: string) =>
    backend
      .getState()
      .tokens.filter((t) => t.adminId === adminId && t.purpose === 'INVITATION')
      .at(-1)!;

  it('접수 확인 전 링크는 쓸 수 없고, 확인 후 24시간 동안 쓸 수 있다', async () => {
    let now = Date.now();
    const { backend } = await as('super@plasurf.test', () => now);
    const account = await backend.adminAccounts.invite({ email: 'a@plasurf.test', roleCodes: ['SUPERADMIN'] });
    const { token } = newest(backend, account.id);
    expect((await failure(backend.auth.validateLink({ purpose: 'invitation', token }))).code).toBe('LINK_INVALID');

    now += 2_000;
    expect((await backend.adminAccounts.get(account.id)).invitation).not.toBeNull();
    await backend.auth.validateLink({ purpose: 'invitation', token });

    now += 24 * 60 * 60 * 1000;
    expect((await failure(backend.auth.validateLink({ purpose: 'invitation', token }))).code).toBe('LINK_INVALID');
  });

  it('발송 실패·확인 불가면 새 링크는 활성화되지 않고 이전 활성 링크가 원래 만료까지 남는다', async () => {
    let now = Date.now();
    const { backend, ids } = await as('owner@plasurf.test', () => now);
    const old = newest(backend, ids.invited);
    for (const outcome of ['failed', 'unknown'] as const) {
      backend.dev.setEmailDeliveryOutcome(outcome);
      await backend.adminAccounts.reissueInvitation(ids.invited);
      const attempt = newest(backend, ids.invited);
      now += 10_000;
      const detail = await backend.adminAccounts.get(ids.invited);
      expect(detail.invitationDelivery?.status).toBe(outcome);
      expect(detail.invitation).toEqual({ issuedAt: old.issuedAt, expiresAt: old.expiresAt });
      expect((await failure(backend.auth.validateLink({ purpose: 'invitation', token: attempt.token }))).code).toBe(
        'LINK_INVALID',
      );
    }
    await backend.auth.acceptInvitation({ token: old.token, password: PASSWORD });
  });

  it('새 시도가 시작되면 아직 활성화되지 않은 이전 시도는 늦게 접수돼도 활성화되지 않는다', async () => {
    let now = Date.now();
    const { backend } = await as('super@plasurf.test', () => now);
    backend.dev.setEmailDeliveryOutcome('unknown');
    const account = await backend.adminAccounts.invite({ email: 'b@plasurf.test', roleCodes: ['SUPERADMIN'] });
    const first = newest(backend, account.id);
    backend.dev.setEmailDeliveryOutcome('accepted');
    await backend.adminAccounts.reissueInvitation(account.id);
    expect(backend.getState().tokens.find((t) => t.id === first.id)?.revokedAt).not.toBeNull();
    now += 10_000;
    const second = newest(backend, account.id);
    await backend.adminAccounts.list();
    expect(backend.getState().tokens.find((t) => t.id === second.id)?.activatedAt).not.toBeNull();
    expect((await failure(backend.auth.validateLink({ purpose: 'invitation', token: first.token }))).code).toBe(
      'LINK_INVALID',
    );
  });

  it('수락하면 접수 대기 중인 다른 시도도 폐기된다', async () => {
    const { backend, ids } = await as('owner@plasurf.test');
    const old = newest(backend, ids.invited);
    await backend.adminAccounts.reissueInvitation(ids.invited);
    const pending = newest(backend, ids.invited);
    await backend.auth.acceptInvitation({ token: old.token, password: PASSWORD });
    expect(backend.getState().tokens.find((t) => t.id === pending.id)?.revokedAt).not.toBeNull();
  });
});

describe('mock 역할 부여·해제', () => {
  it('SUPERADMIN은 OWNER 계정과 자신의 역할을 바꿀 수 없다', async () => {
    const { backend, ids } = await as('super@plasurf.test');
    expect((await failure(backend.adminAccounts.revokeRole(ids.owner, 'SUPERADMIN'))).status).toBe(403);
    expect((await failure(backend.adminAccounts.revokeRole(ids.super, 'SUPERADMIN'))).status).toBe(403);
  });

  it('OWNER는 자신의 SUPERADMIN도 해제할 수 있고, 다음 요청부터 반영된다', async () => {
    const { backend, ids } = await as('owner@plasurf.test');
    await backend.adminAccounts.revokeRole(ids.owner, 'SUPERADMIN');
    expect((await backend.auth.getMe()).admin.roleCodes).toEqual(['OWNER']);
    expect((await failure(backend.places.search({}))).status).toBe(403);
  });

  it('OWNER 역할은 부여·해제할 수 없다', async () => {
    const { backend, ids } = await as('owner@plasurf.test');
    expect((await failure(backend.adminAccounts.grantRole(ids.super, 'OWNER'))).status).toBe(403);
  });

  it('초대 권한을 잃으면 그 관리자가 보낸 미사용 초대 링크가 폐기된다', async () => {
    const { backend, ids } = await as('owner@plasurf.test');
    const invitation = backend.getState().tokens.find((t) => t.adminId === ids.invited)!;
    expect(invitation.issuedByAdminId).toBe(ids.super);
    await backend.adminAccounts.revokeRole(ids.super, 'SUPERADMIN');
    expect(backend.getState().tokens.find((t) => t.id === invitation.id)?.revokedAt).not.toBeNull();
    expect((await backend.adminAccounts.list()).items.find((a) => a.id === ids.invited)?.invitation).toBeNull();
  });
});

describe('mock 관리자 상세', () => {
  it('활성화 시각과 초대한 관리자를 준다', async () => {
    const { backend, ids } = await as('owner@plasurf.test');
    const invited = await backend.adminAccounts.get(ids.invited);
    expect(invited).toMatchObject({
      status: 'invited',
      activatedAt: null,
      invitationIssuedBy: { id: ids.super, email: 'super@plasurf.test' },
    });
    expect((await backend.adminAccounts.get(ids.owner)).activatedAt).not.toBeNull();
    expect((await failure(backend.adminAccounts.get('nope'))).status).toBe(404);
  });

  it('초대를 수락하면 활성화 시각이 생긴다', async () => {
    const { backend, ids } = await as('owner@plasurf.test');
    const token = backend.getState().tokens.find((t) => t.adminId === ids.invited)!;
    await backend.auth.acceptInvitation({ token: token.token, password: 'a long enough password' });
    expect((await backend.adminAccounts.get(ids.invited)).activatedAt).not.toBeNull();
  });
});

describe('mock 역할 이력 (제안 API)', () => {
  it('seed: super@는 해제 후 재부여된 이력이 최근 부여 순으로 나온다', async () => {
    const { backend, ids } = await as('owner@plasurf.test');
    const { items } = await backend.adminAccounts.listRoleAssignments(ids.super);
    expect(items.map((a) => [a.grantedBy?.email, a.revokedBy?.email ?? null])).toEqual([
      ['owner@plasurf.test', null],
      ['owner@plasurf.test', 'owner@plasurf.test'],
    ]);
  });

  it('해제는 현재 행에 해제자를 남기고, 재부여는 새 행을 만든다', async () => {
    const { backend, ids } = await as('owner@plasurf.test');
    await backend.adminAccounts.revokeRole(ids.super, 'SUPERADMIN');
    await backend.adminAccounts.grantRole(ids.super, 'SUPERADMIN');
    const { items } = await backend.adminAccounts.listRoleAssignments(ids.super);
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ revokedAt: null, grantedBy: { email: 'owner@plasurf.test' } });
    expect(items[1]).toMatchObject({ revokedBy: { email: 'owner@plasurf.test' } });
  });

  it('초대하면 초기 역할의 부여 이력이 초대한 관리자로 남는다', async () => {
    const { backend } = await as('super@plasurf.test');
    const account = await backend.adminAccounts.invite({ email: 'h@plasurf.test', roleCodes: ['SUPERADMIN'] });
    const { items } = await backend.adminAccounts.listRoleAssignments(account.id);
    expect(items.map((a) => [a.roleCode, a.grantedBy?.email])).toEqual([['SUPERADMIN', 'super@plasurf.test']]);
  });

  it('최초 OWNER는 초기 설정(부여자 없음)', async () => {
    const { backend, ids } = await as('owner@plasurf.test');
    const owner = (await backend.adminAccounts.listRoleAssignments(ids.owner)).items.find(
      (a) => a.roleCode === 'OWNER',
    );
    expect(owner?.grantedBy).toBeNull();
  });
});

describe('mock 이메일로 관리자 찾기 (GET /admins?email=)', () => {
  it('정규화한 이메일과 정확히 일치하는 계정만 준다', async () => {
    const { backend } = await as('owner@plasurf.test');
    expect((await backend.adminAccounts.list({ email: ' Super@Plasurf.test ' })).items.map((a) => a.email)).toEqual([
      'super@plasurf.test',
    ]);
    expect((await backend.adminAccounts.list({ email: 'super@plasurf' })).items).toEqual([]);
  });
});
