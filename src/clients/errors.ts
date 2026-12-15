/** 공통 오류 계약(design/api/README.md#오류와-재시도)을 본뜬 클라이언트 오류 */
export interface ApiFieldError {
  field: string;
  code: string;
}

/**
 * (확정) 표시가 있는 코드는 docs 계약, 나머지는 계약에 코드 이름이 없어 쓰는 임시값이다.
 * - VALIDATION_FAILED (400): 필수 값 누락·타입 오류·limit 범위 밖 (확정)
 * - INVALID_CURSOR (400): 형식이 잘못됐거나 쓸 수 없는 커서. 첫 페이지부터 다시 읽는다 (확정)
 * - INVALID_CREDENTIALS (401): 로그인 실패. 계정 존재·상태를 구분하지 않는다. (상태만 확정, 코드 이름은 임시)
 * - SESSION_UNAVAILABLE (401): 관리자 세션 없음·만료(유휴 30분·절대 8시간)·폐기 (확정)
 * - TOO_MANY_ATTEMPTS (429): 로그인 시도 제한·재설정 요청 한도. Retry-After (상태만 확정, 코드 이름은 임시)
 * - SERVICE_UNAVAILABLE (503): 일시 장애
 * - LINK_INVALID (404): 초대·재설정 링크가 없거나 활성화 전·만료·사용·폐기됨, 또는 초대 발급자의 권한 상실 (확정)
 * - PASSWORD_INVALID (400): 새 비밀번호 거절. fieldErrors의 password 코드로 사유 구분 (확정)
 *   (TOO_SHORT | TOO_LONG | BLOCKED)
 * - FORBIDDEN (403): 현재 역할로 할 수 없는 작업
 * - NOT_FOUND / PLACE_NOT_FOUND (404)
 * - PLACE_INVALID · TAXONOMY_INVALID (400): fieldErrors로 필드별 사유 (확정)
 * - CODE_DUPLICATE (409): 카테고리·레이블 코드 중복. fieldErrors의 code DUPLICATE (확정)
 * - CATEGORY_STILL_PRIMARY (409): 대표로 쓰는 장소가 있어 비활성화 불가. details.affectedPlaceCount (확정)
 * - PLACE_VERSION_CONFLICT (409): 장소 편집 버전이 달라 수정하지 않음 (확정)
 * - PLACE_PHOTO_UPLOAD_UNAVAILABLE (409): 준비되지 않았거나 소비·만료된 사진 업로드 (확정)
 * - ADMIN_INVALID (400): 초대 입력 오류. fieldErrors의 roleCodes로 사유 (확정)
 * - ADMIN_EMAIL_IN_USE (409): 이미 등록된 관리자 이메일. 추가 발송·역할 변경 없이 기존 계정 유지 (확정)
 * - ADMIN_ALREADY_ACTIVE (409): 초대 상태가 아닌 계정에 초대 링크 재발급 (상태만 확정, 코드 이름은 임시)
 * - MODERATION_INVALID (400): 조치 입력 오류. reason의 REQUIRED·TOO_LONG, reportIds의 NOT_LINKABLE,
 *   reversesActionId의 NOT_FOUND (확정)
 * - MODERATION_CONFLICT (409): 이미 제한 중·삭제된 대상 제한·이미 종료된 제한 해제. 최신 상태를 다시 읽는다 (확정)
 * - fieldErrors의 INVALID_CHARACTER: 널 문자·짝 없는 서로게이트 등 저장할 수 없는 문자. PLACE_INVALID·TAXONOMY_INVALID·
 *   MODERATION_INVALID에서 쓴다. 거절 규칙은 확정(공통 입력 기준), 코드 이름은 임시
 * - IMAGE_INVALID (400): 업로드 발급 거절. contentType의 UNSUPPORTED_TYPE, sizeBytes의 TOO_LARGE (확정)
 *   업로드 뒤의 실패는 상태 조회의 errorCode(UNSUPPORTED_TYPE | TOO_LARGE | PROCESSING_FAILED)로 받는다.
 */
export type KnownErrorCode =
  | 'VALIDATION_FAILED'
  | 'INVALID_CURSOR'
  | 'INVALID_CREDENTIALS'
  | 'SESSION_UNAVAILABLE'
  | 'TOO_MANY_ATTEMPTS'
  | 'SERVICE_UNAVAILABLE'
  | 'LINK_INVALID'
  | 'PASSWORD_INVALID'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'PLACE_NOT_FOUND'
  | 'PLACE_INVALID'
  | 'TAXONOMY_INVALID'
  | 'CODE_DUPLICATE'
  | 'IMAGE_INVALID'
  | 'ADMIN_INVALID'
  | 'ADMIN_EMAIL_IN_USE'
  | 'ADMIN_ALREADY_ACTIVE'
  | 'CATEGORY_STILL_PRIMARY'
  | 'PLACE_PHOTO_UPLOAD_UNAVAILABLE'
  | 'PLACE_VERSION_CONFLICT'
  | 'MODERATION_INVALID'
  | 'MODERATION_CONFLICT';

export class ApiError extends Error {
  readonly status: number;
  readonly code: KnownErrorCode | (string & {});
  readonly fieldErrors: ApiFieldError[];
  readonly requestId: string | null;
  /** 429의 Retry-After(초) */
  readonly retryAfterSeconds: number | null;
  /** 오류별 부가 값. 지원 필드는 각 API가 정한다(예: CATEGORY_STILL_PRIMARY의 affectedPlaceCount). */
  readonly details: Record<string, unknown>;

  constructor(
    status: number,
    code: ApiError['code'],
    message: string,
    options: {
      fieldErrors?: ApiFieldError[];
      requestId?: string;
      retryAfterSeconds?: number;
      details?: Record<string, unknown>;
    } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = options.fieldErrors ?? [];
    this.requestId = options.requestId ?? null;
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
    this.details = options.details ?? {};
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
