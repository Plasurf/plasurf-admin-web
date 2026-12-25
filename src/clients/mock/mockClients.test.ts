import { describe, expect, it } from 'vitest';
import { MOCK_PASSWORD, createMockBackend } from './mockBackend';
import { createMockClients } from './mockClients';

describe('mock 클라이언트', () => {
  it('오류에 요청 ID를 붙인다', async () => {
    const clients = createMockClients(createMockBackend());
    const error = await clients.auth.getMe().catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 401, requestId: expect.stringMatching(/^req_mock_/) });
  });

  it('증빙 사진의 accessPath를 이미지 주소로 바꿔 준다', async () => {
    const backend = createMockBackend();
    const clients = createMockClients(backend);
    await clients.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
    const stored = backend.getState().snapshots.find((s) => s.photos.length === 2)!;
    const snapshot = await clients.moderation.getSnapshot(stored.id);
    expect(snapshot.photos).toEqual(stored.photos.map((p) => ({ id: p.id, url: p.url })));
  });
});
