import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it } from 'vitest';
import type { AdminSession } from '../../domain/admin';
import { sessionQueryKey } from './session';
import { endSession, sessionLost, startSession } from './sessionActions';
import { clearSessionEnd, peekSessionEnd } from './sessionEnd';

const session = (id: string) => ({ admin: { id } }) as unknown as AdminSession;

function withCache(current: AdminSession | null) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(sessionQueryKey, current);
  queryClient.setQueryData(['admins'], ['이전 관리자가 본 목록']);
  return queryClient;
}

afterEach(clearSessionEnd);

describe('세션 시작·종료', () => {
  it('로그인하면 이전 캐시를 지우고 세션을 채우며 종료 사유를 비운다', () => {
    const queryClient = withCache(null);
    endSession(queryClient, 'expired');
    startSession(queryClient, session('b'));
    expect(queryClient.getQueryData(['admins'])).toBeUndefined();
    expect(queryClient.getQueryData(sessionQueryKey)).toEqual(session('b'));
    expect(peekSessionEnd()).toBeNull();
  });

  it('세션이 끝나면(만료·로그아웃) 세션 외 캐시를 지운다', () => {
    const queryClient = withCache(session('a'));
    endSession(queryClient, 'expired');
    expect(queryClient.getQueryData(['admins'])).toBeUndefined();
    expect(queryClient.getQueryData(sessionQueryKey)).toBeNull();
    expect(peekSessionEnd()).toBe('expired');
  });

  it('세션 조회가 401이면, 세션이 있었을 때만 만료로 보고 캐시를 지운다', () => {
    const fresh = withCache(null);
    sessionLost(fresh);
    expect(peekSessionEnd()).toBeNull();
    expect(fresh.getQueryData(['admins'])).toBeDefined();

    const active = withCache(session('a'));
    sessionLost(active);
    expect(peekSessionEnd()).toBe('expired');
    expect(active.getQueryData(['admins'])).toBeUndefined();
  });
});
