import { ApiError, type ApiFieldError } from '../errors';

type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  query?: Record<string, QueryValue>;
  body?: unknown;
}

export type Requester = <T>(method: string, path: string, options?: RequestOptions) => Promise<T>;

/**
 * 관리 API 요청. 같은 출처의 세션 쿠키(`plasurf_admin_session`, Path=/api/v1)를 쓰므로 credentials는 same-origin이다.
 * 상태 변경 요청의 Origin은 브라우저가 붙이고 서버가 허용 출처와 비교한다(design/api/README.md#기본-주소와-인증).
 *
 * - 2xx: 본문이 있으면 JSON, 없으면(204·202 빈 본문) undefined
 * - 그 밖: 공통 오류 본문을 ApiError로 바꾼다. Retry-After는 헤더에서, 요청 ID는 본문이 없으면 X-Request-Id에서 읽는다.
 * - 네트워크 오류(fetch reject)는 그대로 던진다. 화면에서는 다시 시도할 수 있는 일반 오류로 보인다.
 */
export function createRequester(baseUrl: string, fetchImpl: typeof fetch = (...args) => fetch(...args)): Requester {
  return async <T>(method: string, path: string, options: RequestOptions = {}): Promise<T> => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const init: RequestInit = { method, headers, credentials: 'same-origin' };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    const response = await fetchImpl(`${baseUrl}${path}${queryString(options.query)}`, init);
    const text = await response.text();
    if (response.ok) return (text ? JSON.parse(text) : undefined) as T;
    throw toApiError(response, text);
  };
}

function queryString(query: RequestOptions['query']): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const encoded = params.toString();
  return encoded ? `?${encoded}` : '';
}

interface ErrorBody {
  code?: unknown;
  message?: unknown;
  fieldErrors?: unknown;
  requestId?: unknown;
  details?: unknown;
}

function toApiError(response: Response, text: string): ApiError {
  let body: ErrorBody = {};
  try {
    const parsed: unknown = text ? JSON.parse(text) : {};
    if (parsed && typeof parsed === 'object') body = parsed as ErrorBody;
  } catch {
    // 프록시·게이트웨이가 HTML 등을 돌려준 경우. 상태 코드로만 판단한다.
  }
  const retryAfter = Number(response.headers.get('Retry-After'));
  const requestId = typeof body.requestId === 'string' ? body.requestId : response.headers.get('X-Request-Id');
  return new ApiError(
    response.status,
    typeof body.code === 'string' ? body.code : fallbackCode(response.status),
    typeof body.message === 'string' ? body.message : response.statusText,
    {
      fieldErrors: Array.isArray(body.fieldErrors) ? (body.fieldErrors as ApiFieldError[]) : [],
      requestId: requestId ?? undefined,
      retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
      details: body.details && typeof body.details === 'object' ? (body.details as Record<string, unknown>) : undefined,
    },
  );
}

/** 오류 본문이 없을 때 상태 코드로 공통 코드를 고른다. */
function fallbackCode(status: number): string {
  if (status === 401) return 'SESSION_UNAVAILABLE';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 405) return 'METHOD_NOT_ALLOWED';
  if (status === 503) return 'SERVICE_UNAVAILABLE';
  if (status >= 500) return 'INTERNAL_ERROR';
  return 'UNKNOWN_ERROR';
}
