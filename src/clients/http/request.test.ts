import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../errors';
import { createRequester } from './request';

function fakeFetch(response: Response) {
  return vi.fn<typeof fetch>(async () => response);
}

describe('관리 API 요청', () => {
  it('기본 주소·쿼리를 붙이고 JSON 본문을 보낸다', async () => {
    const fetchImpl = fakeFetch(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const request = createRequester('/api/v1', fetchImpl);

    const result = await request('POST', '/reports', {
      query: { targetType: 'POST', cursor: null, limit: 20, activeOnly: true, email: '' },
      body: { reason: '가' },
    });

    expect(result).toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('/api/v1/reports?targetType=POST&limit=20&activeOnly=true');
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin', body: '{"reason":"가"}' });
    expect((init!.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('빈 본문(204·202)은 undefined를 돌려준다', async () => {
    const request = createRequester('/api/v1', fakeFetch(new Response(null, { status: 204 })));
    await expect(request('DELETE', '/auth/session')).resolves.toBeUndefined();
  });

  it('공통 오류 본문과 Retry-After 헤더를 ApiError로 바꾼다', async () => {
    const body = {
      code: 'LOGIN_RATE_LIMITED',
      message: '잠시 후 다시 시도해 주세요.',
      fieldErrors: [{ field: 'email', code: 'X' }],
      requestId: 'req_1',
      details: { affectedPlaceCount: 2 },
    };
    const response = new Response(JSON.stringify(body), { status: 429, headers: { 'Retry-After': '120' } });
    const request = createRequester('/api/v1', fakeFetch(response));

    const error = await request('POST', '/auth/session').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 429,
      code: 'LOGIN_RATE_LIMITED',
      retryAfterSeconds: 120,
      requestId: 'req_1',
      fieldErrors: [{ field: 'email', code: 'X' }],
      details: { affectedPlaceCount: 2 },
    });
  });

  it('오류 본문이 JSON이 아니면 상태 코드로 공통 코드를 고르고 요청 ID는 헤더에서 읽는다', async () => {
    const response = new Response('<html>Bad Gateway</html>', {
      status: 502,
      statusText: 'Bad Gateway',
      headers: { 'X-Request-Id': 'req_h' },
    });
    const request = createRequester('/api/v1', fakeFetch(response));

    const error = await request('GET', '/me').catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 502, code: 'INTERNAL_ERROR', requestId: 'req_h', retryAfterSeconds: null });
  });

  it('본문 없는 401은 SESSION_UNAVAILABLE로 본다', async () => {
    const request = createRequester('/api/v1', fakeFetch(new Response(null, { status: 401 })));
    await expect(request('GET', '/me')).rejects.toMatchObject({ status: 401, code: 'SESSION_UNAVAILABLE' });
  });
});
