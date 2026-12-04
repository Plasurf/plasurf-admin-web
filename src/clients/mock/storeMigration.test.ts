import { expect, it } from 'vitest';
import { MOCK_PASSWORD, createMockBackend } from './mockBackend';

// 기능이 추가되기 전에 저장된 상태(신고 데이터 없음)를 읽어도 빠진 항목은 seed로 채워져야 한다.
it('저장된 상태에 빠진 항목은 seed 기본값으로 채운다', async () => {
  const fresh = createMockBackend();
  const partial: Record<string, unknown> = { ...fresh.getState() };
  for (const key of ['members', 'contents', 'snapshots', 'reports', 'moderationActions']) delete partial[key];
  const memory = new Map<string, string>([['plasurf-admin-mock-v7', JSON.stringify(partial)]]);
  const storage = {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
  } as Storage;

  const backend = createMockBackend({ storage });
  await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
  const { items } = await backend.moderation.listTargets();
  expect(items.length).toBeGreaterThan(0);
});
