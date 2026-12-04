import { describe, expect, it } from 'vitest';
import { createMockBackend } from './mockBackend';
import { createMockClients } from './mockClients';

describe('mock 클라이언트', () => {
  it('오류에 요청 ID를 붙인다', async () => {
    const clients = createMockClients(createMockBackend());
    const error = await clients.auth.getMe().catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 401, requestId: expect.stringMatching(/^req_mock_/) });
  });
});
