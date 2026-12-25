import { describe, expect, it, vi } from 'vitest';
import { createHttpClients } from './httpClients';
import type { Requester } from './request';

function setup(response: unknown = undefined) {
  const request = vi.fn(async () => response) as unknown as Requester & ReturnType<typeof vi.fn>;
  return { request, clients: createHttpClients('/api/v1', request) };
}

describe('관리 API HTTP 어댑터', () => {
  it('증빙 사진의 accessPath를 관리 API 기본 주소 뒤에 붙여 이미지 주소로 바꾼다', async () => {
    const { clients, request } = setup({
      id: 's1',
      photos: [{ id: 'p1', accessPath: '/report-snapshots/s1/photos/p1' }],
    });

    const snapshot = await clients.moderation.getSnapshot('s1');

    expect(request).toHaveBeenCalledWith('GET', '/report-snapshots/s1', { query: undefined });
    expect(snapshot.photos).toEqual([{ id: 'p1', url: '/api/v1/report-snapshots/s1/photos/p1' }]);
  });

  it('장소 수정은 PATCH 본문에 expectedVersion을 함께 보낸다', async () => {
    const { clients, request } = setup({});

    await clients.places.update('place/1', { name: '새 이름' }, 'v3');

    expect(request).toHaveBeenCalledWith('PATCH', '/places/place%2F1', {
      body: { name: '새 이름', expectedVersion: 'v3' },
    });
  });

  it('역할 부여·해제는 경로로 역할을 보내고 본문이 없다', async () => {
    const { clients, request } = setup();

    await clients.adminAccounts.grantRole('a1', 'SUPERADMIN');
    await clients.adminAccounts.revokeRole('a1', 'SUPERADMIN');

    expect(request).toHaveBeenNthCalledWith(1, 'PUT', '/admins/a1/roles/SUPERADMIN', { body: undefined });
    expect(request).toHaveBeenNthCalledWith(2, 'DELETE', '/admins/a1/roles/SUPERADMIN', { body: undefined });
  });

  it('목록 조회는 조회 조건을 쿼리로 넘긴다', async () => {
    const { clients, request } = setup({ items: [], nextCursor: null });

    await clients.moderation.listActions({ targetType: 'post', targetId: 't1', activeOnly: true, limit: 100 });

    expect(request).toHaveBeenCalledWith('GET', '/moderation-actions', {
      query: { targetType: 'post', targetId: 't1', activeOnly: true, limit: 100 },
    });
  });
});
