import { hashKey, type QueryClient } from '@tanstack/react-query';
import type { AdminSession } from '../../domain/admin';
import { sessionQueryKey } from './session';
import { clearSessionEnd, markSessionEnded, type SessionEndReason } from './sessionEnd';

/**
 * 세션 시작·종료는 이 두 함수로만 한다.
 * 세션이 바뀌는 순간 세션 외의 캐시를 지워, 다음에 로그인한 관리자가 이전 관리자의 데이터를 보지 않게 한다.
 */
function removeNonSessionQueries(queryClient: QueryClient) {
  queryClient.removeQueries({ predicate: (query) => query.queryHash !== hashKey(sessionQueryKey) });
}

/** 로그인 성공(로그인 화면, mock 빠른 로그인) */
export function startSession(queryClient: QueryClient, session: AdminSession) {
  clearSessionEnd();
  removeNonSessionQueries(queryClient);
  queryClient.setQueryData(sessionQueryKey, session);
}

/**
 * 세션 종료. logout은 직접 로그아웃·비밀번호 재설정·mock 초기화처럼 안내가 필요 없는 경우,
 * expired는 사용 중 세션을 잃은 경우(로그인 화면에 안내하고 원래 경로로 돌아온다).
 */
export function endSession(queryClient: QueryClient, reason: SessionEndReason) {
  markSessionEnded(reason);
  removeNonSessionQueries(queryClient);
  queryClient.setQueryData(sessionQueryKey, null);
}

/** 세션 조회 중에 401을 받아 세션이 없어졌다(세션 쿼리 값은 조회 결과 null로 채워진다). */
export function sessionLost(queryClient: QueryClient) {
  if (!queryClient.getQueryData(sessionQueryKey)) return;
  markSessionEnded('expired');
  removeNonSessionQueries(queryClient);
}
