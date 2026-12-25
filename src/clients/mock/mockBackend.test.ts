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

describe('mock 관리자 인증', () => {
  it('이메일은 대소문자·앞뒤 공백과 무관하게 로그인한다', async () => {
    const backend = createMockBackend();
    const session = await backend.auth.login({ email: ' Owner@Plasurf.test ', password: MOCK_PASSWORD });
    expect(session.admin.roleCodes).toEqual(['OWNER', 'SUPERADMIN']);
    expect((await backend.auth.getMe()).admin.email).toBe('owner@plasurf.test');
  });

  it('비밀번호의 앞뒤 공백은 보존한다', async () => {
    const backend = createMockBackend();
    const error = await failure(backend.auth.login({ email: 'owner@plasurf.test', password: ` ${MOCK_PASSWORD}` }));
    expect(error.code).toBe('INVALID_CREDENTIALS');
  });

  it('초대 중 계정과 없는 계정은 비밀번호 오류와 같은 응답을 준다', async () => {
    const backend = createMockBackend();
    const invited = await failure(backend.auth.login({ email: 'invited@plasurf.test', password: MOCK_PASSWORD }));
    const unknown = await failure(backend.auth.login({ email: 'nobody@plasurf.test', password: MOCK_PASSWORD }));
    expect([invited.status, invited.code]).toEqual([401, 'INVALID_CREDENTIALS']);
    expect([unknown.status, unknown.code]).toEqual([401, 'INVALID_CREDENTIALS']);
  });

  it('15분 안에 이메일 기준 5회 실패하면 5분, 반복마다 두 배로 차단한다', async () => {
    let now = 1_000_000;
    const backend = createMockBackend({ now: () => now });
    const attempt = () => failure(backend.auth.login({ email: 'owner@plasurf.test', password: 'wrong password!!' }));

    // 기준에 닿은 다섯 번째 실패도 401이고, 다음 요청부터 429다.
    for (let i = 0; i < 5; i += 1) expect((await attempt()).status).toBe(401);
    const locked = await attempt();
    expect([locked.status, locked.code, locked.retryAfterSeconds]).toEqual([429, 'LOGIN_RATE_LIMITED', 300]);

    now += 5 * 60_000;
    for (let i = 0; i < 5; i += 1) expect((await attempt()).status).toBe(401);
    expect((await attempt()).retryAfterSeconds).toBe(600); // 두 번째 차단 → 10분

    now += 10 * 60_000;
    await backend.auth.login({ email: 'owner@plasurf.test', password: MOCK_PASSWORD });
    // 성공은 이메일 집계만 지우고 접속 출처 집계는 남긴다.
    expect(Object.keys(backend.getState().throttles)).toEqual(['source']);
  });

  it('15분 집계 구간이 지나면 실패 수를 새로 센다', async () => {
    let now = 1_000_000;
    const backend = createMockBackend({ now: () => now });
    const attempt = () => failure(backend.auth.login({ email: 'owner@plasurf.test', password: 'wrong password!!' }));
    for (let i = 0; i < 4; i += 1) await attempt();
    now += 15 * 60_000;
    await attempt();
    expect((await attempt()).status).toBe(401);
  });

  it('접속 출처 기준 20회 실패하면 이메일과 관계없이 15분 차단한다', async () => {
    const now = 1_000_000;
    const backend = createMockBackend({ now: () => now });
    for (let i = 0; i < 20; i += 1) {
      const error = await failure(backend.auth.login({ email: `user${i}@plasurf.test`, password: 'wrong password!!' }));
      expect(error.status).toBe(401);
    }
    const locked = await failure(backend.auth.login({ email: 'owner@plasurf.test', password: MOCK_PASSWORD }));
    expect([locked.status, locked.code, locked.retryAfterSeconds]).toEqual([429, 'LOGIN_RATE_LIMITED', 900]);
  });

  it('역할 변경은 다음 요청에 반영된다', async () => {
    const backend = createMockBackend();
    const { admin } = await backend.auth.login({ email: 'owner@plasurf.test', password: MOCK_PASSWORD });
    backend.dev.setRole(admin.id, 'SUPERADMIN', false);
    expect((await backend.auth.getMe()).admin.roleCodes).toEqual(['OWNER']);
  });

  it('만료·로그아웃한 세션은 401이다', async () => {
    const backend = createMockBackend();
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    backend.dev.expireCurrentSession();
    expect((await failure(backend.auth.getMe())).code).toBe('SESSION_UNAVAILABLE');

    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    await backend.auth.logout();
    expect((await failure(backend.auth.getMe())).status).toBe(401);
  });

  it('새로 로그인하면 이 브라우저의 이전 세션(다른 계정 포함)을 폐기한다', async () => {
    const backend = createMockBackend();
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    const first = backend.getState().currentSessionId;
    await backend.auth.login({ email: 'owner@plasurf.test', password: MOCK_PASSWORD });
    const sessions = backend.getState().sessions;
    expect(sessions.find((s) => s.id === first)?.revokedAt).not.toBeNull();
    expect(sessions.find((s) => s.id === backend.getState().currentSessionId)?.revokedAt).toBeNull();
  });

  it('요청마다 반영하는 초대 발송 확정은 이전 상태 객체를 바꾸지 않는다', async () => {
    let now = Date.now();
    const backend = createMockBackend({ now: () => now });
    await backend.auth.login({ email: 'owner@plasurf.test', password: MOCK_PASSWORD });
    await backend.adminAccounts.invite({ email: 'new@plasurf.test', roleCodes: ['SUPERADMIN'] });
    const before = backend.getState();
    const pendingBefore = JSON.stringify(before.tokens);
    now += 10_000; // 발송 결과 확정 시한(최대 5초)이 지났다
    await backend.auth.getMe();
    expect(JSON.stringify(before.tokens)).toBe(pendingBefore);
    expect(backend.getState()).not.toBe(before);
    expect(backend.getState().tokens.filter((t) => t.delivery && !t.delivery.settled)).toHaveLength(0);
  });

  it('장애 주입 시 503을 준다', async () => {
    const backend = createMockBackend();
    backend.dev.setFailureMode('unavailable');
    expect((await failure(backend.auth.getMe())).status).toBe(503);
  });
});

const NEW_PASSWORD = 'a brand new password';

function latestToken(backend: ReturnType<typeof createMockBackend>, purpose: 'INVITATION' | 'PASSWORD_RESET') {
  const token = backend
    .getState()
    .tokens.filter((t) => t.purpose === purpose)
    .at(-1);
  if (!token) throw new Error('토큰 없음');
  return token;
}

describe('mock 비밀번호 재설정', () => {
  it('계정 존재 여부와 관계없이 성공하고, 활성 계정에만 메일을 보낸다', async () => {
    const backend = createMockBackend();
    const before = backend.getState().outbox.length;
    await backend.auth.requestPasswordReset({ email: 'nobody@plasurf.test' });
    await backend.auth.requestPasswordReset({ email: 'invited@plasurf.test' });
    expect(backend.getState().outbox.length).toBe(before);
    await backend.auth.requestPasswordReset({ email: 'Super@plasurf.test' });
    expect(backend.getState().outbox.length).toBe(before + 1);
  });

  it('재요청하면 이전 링크를 폐기한다', async () => {
    const backend = createMockBackend();
    await backend.auth.requestPasswordReset({ email: 'super@plasurf.test' });
    const first = latestToken(backend, 'PASSWORD_RESET');
    await backend.auth.requestPasswordReset({ email: 'super@plasurf.test' });
    expect((await failure(backend.auth.resetPassword({ token: first.token, password: NEW_PASSWORD }))).code).toBe(
      'LINK_INVALID',
    );
  });

  it('재설정하면 이메일 단위 로그인 차단을 풀고 접속 출처 집계는 남긴다', async () => {
    const backend = createMockBackend();
    const attempt = () => failure(backend.auth.login({ email: 'super@plasurf.test', password: 'wrong password!!' }));
    for (let i = 0; i < 5; i += 1) await attempt();
    expect((await attempt()).code).toBe('LOGIN_RATE_LIMITED');

    await backend.auth.requestPasswordReset({ email: 'super@plasurf.test' });
    await backend.auth.resetPassword({ token: latestToken(backend, 'PASSWORD_RESET').token, password: NEW_PASSWORD });

    expect(Object.keys(backend.getState().throttles)).toEqual(['source']);
    await backend.auth.login({ email: 'super@plasurf.test', password: NEW_PASSWORD });
  });

  it('재설정하면 링크를 소비하고 기존 세션을 모두 폐기한다', async () => {
    const backend = createMockBackend();
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    await backend.auth.requestPasswordReset({ email: 'super@plasurf.test' });
    const { token } = latestToken(backend, 'PASSWORD_RESET');

    await backend.auth.resetPassword({ token, password: NEW_PASSWORD });
    expect((await failure(backend.auth.getMe())).status).toBe(401);
    expect((await failure(backend.auth.resetPassword({ token, password: NEW_PASSWORD }))).code).toBe('LINK_INVALID');
    expect((await failure(backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD }))).status).toBe(
      401,
    );
    await backend.auth.login({ email: 'super@plasurf.test', password: NEW_PASSWORD });
  });

  it('짧거나 흔한 비밀번호는 거절하고 링크는 그대로 둔다', async () => {
    const backend = createMockBackend();
    await backend.auth.requestPasswordReset({ email: 'super@plasurf.test' });
    const { token } = latestToken(backend, 'PASSWORD_RESET');

    const short = await failure(backend.auth.resetPassword({ token, password: 'short' }));
    expect(short.fieldErrors).toEqual([{ field: 'password', code: 'TOO_SHORT' }]);
    const common = await failure(backend.auth.resetPassword({ token, password: '123456789012345' }));
    expect(common.fieldErrors).toEqual([{ field: 'password', code: 'BLOCKED' }]);
    await backend.auth.resetPassword({ token, password: NEW_PASSWORD });
  });

  it('만료된 링크는 쓸 수 없다', async () => {
    let now = 1_000_000;
    const backend = createMockBackend({ now: () => now });
    await backend.auth.requestPasswordReset({ email: 'super@plasurf.test' });
    now += 30 * 60 * 1000;
    const { token } = latestToken(backend, 'PASSWORD_RESET');
    expect((await failure(backend.auth.resetPassword({ token, password: NEW_PASSWORD }))).code).toBe('LINK_INVALID');
  });
});

describe('mock 초대 수락', () => {
  it('비밀번호를 설정하면 계정이 활성화되고 로그인할 수 있다', async () => {
    const backend = createMockBackend();
    const { token } = latestToken(backend, 'INVITATION');
    await backend.auth.acceptInvitation({ token, password: NEW_PASSWORD });
    const session = await backend.auth.login({ email: 'invited@plasurf.test', password: NEW_PASSWORD });
    expect(session.admin.roleCodes).toEqual(['SUPERADMIN']);
    expect((await failure(backend.auth.acceptInvitation({ token, password: NEW_PASSWORD }))).code).toBe('LINK_INVALID');
  });

  it('발급자가 초대 권한을 잃으면 미사용 링크를 폐기한다', async () => {
    const backend = createMockBackend();
    const invitation = latestToken(backend, 'INVITATION');
    backend.dev.setRole(invitation.issuedByAdminId!, 'SUPERADMIN', false);
    expect(backend.getState().tokens.find((t) => t.id === invitation.id)?.revokedAt).not.toBeNull();
    expect(
      (await failure(backend.auth.acceptInvitation({ token: invitation.token, password: NEW_PASSWORD }))).code,
    ).toBe('LINK_INVALID');
  });

  it('다른 관리자가 재발급한 링크로는 수락할 수 있다', async () => {
    let now = Date.now();
    const backend = createMockBackend({ now: () => now });
    const invitation = latestToken(backend, 'INVITATION');
    backend.dev.setRole(invitation.issuedByAdminId!, 'SUPERADMIN', false);
    backend.dev.reissueInvitation(invitation.adminId);
    const { token } = latestToken(backend, 'INVITATION');
    now += 10_000; // 발송 접수 확인 → 활성화
    await backend.auth.acceptInvitation({ token, password: NEW_PASSWORD });
  });

  it('재설정 링크로는 초대를 수락할 수 없다', async () => {
    const backend = createMockBackend();
    await backend.auth.requestPasswordReset({ email: 'super@plasurf.test' });
    const { token } = latestToken(backend, 'PASSWORD_RESET');
    expect((await failure(backend.auth.acceptInvitation({ token, password: NEW_PASSWORD }))).code).toBe('LINK_INVALID');
  });
});

describe('mock 링크 사전 확인 (POST /auth/link-validations)', () => {
  it('유효한 초대 링크는 만료 시각과 초대받은 이메일을 준다', async () => {
    const backend = createMockBackend();
    const { token, expiresAt } = latestToken(backend, 'INVITATION');
    expect(await backend.auth.validateLink({ token, purpose: 'invitation' })).toEqual({
      expiresAt,
      email: 'invited@plasurf.test',
    });
  });

  it('재설정 링크에는 이메일을 주지 않고, 확인해도 링크를 소비하지 않는다', async () => {
    const backend = createMockBackend();
    await backend.auth.requestPasswordReset({ email: 'super@plasurf.test' });
    const { token, expiresAt } = latestToken(backend, 'PASSWORD_RESET');
    expect(await backend.auth.validateLink({ token, purpose: 'passwordReset' })).toEqual({ expiresAt });
    await backend.auth.resetPassword({ token, password: NEW_PASSWORD });
  });

  it('쓸 수 없는 링크는 404 LINK_INVALID', async () => {
    let now = 1_000_000;
    const backend = createMockBackend({ now: () => now });
    const invitation = latestToken(backend, 'INVITATION');
    const code = async (token: string, purpose: 'invitation' | 'passwordReset') =>
      (await failure(backend.auth.validateLink({ token, purpose }))).code;

    expect(await code(invitation.token, 'passwordReset')).toBe('LINK_INVALID'); // 용도가 다름
    expect(await code('nope', 'invitation')).toBe('LINK_INVALID'); // 없는 토큰
    backend.dev.setRole(invitation.issuedByAdminId!, 'SUPERADMIN', false);
    expect(await code(invitation.token, 'invitation')).toBe('LINK_INVALID'); // 발급자 권한 상실
    backend.dev.reissueInvitation(invitation.adminId);
    const reissued = latestToken(backend, 'INVITATION');
    now += 73 * 60 * 60 * 1000;
    expect(await code(reissued.token, 'invitation')).toBe('LINK_INVALID'); // 만료
  });
});

describe('mock 관리자 세션 만료 (유휴 30분·절대 8시간)', () => {
  const MIN = 60 * 1000;

  it('요청 없이 30분이 지나면 401 SESSION_UNAVAILABLE', async () => {
    let now = 1_000_000;
    const backend = createMockBackend({ now: () => now });
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    now += 31 * MIN;
    expect((await failure(backend.auth.getMe())).code).toBe('SESSION_UNAVAILABLE');
  });

  it('요청이 있으면 유휴 만료가 연장되고, expiresAt은 먼저 오는 만료 시각', async () => {
    let now = 1_000_000;
    const backend = createMockBackend({ now: () => now });
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    now += 20 * MIN;
    const session = await backend.auth.getMe();
    expect(Date.parse(session.expiresAt)).toBe(now + 30 * MIN);
    now += 20 * MIN; // 로그인부터 40분, 마지막 요청부터 20분
    await backend.auth.getMe();
  });

  it('계속 요청해도 로그인부터 8시간이 지나면 끝난다', async () => {
    let now = 1_000_000;
    const backend = createMockBackend({ now: () => now });
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    for (let i = 0; i < 16; i += 1) {
      now += 29 * MIN;
      await backend.auth.getMe();
    }
    now += 29 * MIN; // 로그인부터 8시간 13분
    expect((await failure(backend.auth.getMe())).status).toBe(401);
  });
});

describe('mock 비밀번호 재설정 요청 한도 (직전 60분)', () => {
  const MIN = 60 * 1000;

  it('정규화한 이메일당 3회까지 보내고, 그 뒤에는 접속 출처에만 집계한다', async () => {
    const backend = createMockBackend();
    const sent = () => backend.getState().outbox.length;
    const before = sent();
    await backend.auth.requestPasswordReset({ email: ' Super@Plasurf.test ' });
    for (let i = 0; i < 3; i += 1) await backend.auth.requestPasswordReset({ email: 'super@plasurf.test' });
    expect(sent()).toBe(before + 3);
    expect(backend.getState().resetRequestLog.source).toHaveLength(4);
    expect(backend.getState().resetRequestLog.byEmail['super@plasurf.test']).toHaveLength(3);
  });

  it('같은 접속 출처는 이메일을 바꿔도 10회 이후 429와 Retry-After를 받는다', async () => {
    let now = 1_000_000;
    const backend = createMockBackend({ now: () => now });
    const invalid = await failure(backend.auth.requestPasswordReset({ email: 'invalid' }));
    expect(invalid.status).toBe(400);
    for (let i = 0; i < 10; i += 1) {
      await backend.auth.requestPasswordReset({ email: `user${i}@plasurf.test` });
      now += MIN;
    }
    const limited = await failure(backend.auth.requestPasswordReset({ email: 'super@plasurf.test' }));
    expect(limited.status).toBe(429);
    expect(limited.retryAfterSeconds).toBe(50 * 60); // 첫 요청부터 60분까지 남은 시간
    now += 50 * MIN;
    await backend.auth.requestPasswordReset({ email: 'super@plasurf.test' });
  });
});
