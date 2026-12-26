/** 공통 오류 계약(design/api/README.md#오류와-재시도)을 본뜬 클라이언트 오류 */
export interface ApiFieldError {
  field: string;
  code: string;
}

/**
 * (확정) 표시가 있는 코드는 docs 계약, 나머지는 계약에 코드 이름이 없어 쓰는 임시값이다.
 * 공통 규약(design/api/README.md#오류와-재시도): 화면은 상태·code·fieldErrors의 code로 분기하고 message는 쓰지 않는다.
 * - VALIDATION_FAILED (400): 요청 형식 오류(필수 값 누락·타입 오류·경로·쿼리 형식·limit 범위). fieldErrors는 항상 생략 (확정)
 * - INVALID_CURSOR (400): 형식이 잘못됐거나 쓸 수 없는 커서. 첫 페이지부터 다시 읽는다 (확정)
 * - INVALID_CREDENTIALS (401): 로그인 실패. 계정 존재·상태를 구분하지 않는다 (확정)
 * - SESSION_UNAVAILABLE (401): 관리자 세션 없음·만료(유휴 30분·절대 8시간)·폐기 (확정)
 * - LOGIN_RATE_LIMITED (429): 로그인 실패 제한. 필수 Retry-After (확정)
 * - PASSWORD_RESET_RATE_LIMITED (429): 재설정 요청의 접속 출처 한도. 필수 Retry-After (확정)
 * - FORBIDDEN (403), NOT_FOUND (404), METHOD_NOT_ALLOWED (405), INTERNAL_ERROR (500): 공통 (확정)
 * - SERVICE_UNAVAILABLE (503): 일시 장애 (확정)
 * - LINK_INVALID (404): 초대·재설정 링크가 없거나 활성화 전·만료·사용·폐기됨, 또는 초대 발급자의 권한 상실 (확정)
 * - PASSWORD_INVALID (400): 새 비밀번호 거절. fieldErrors의 password 코드로 사유 구분 (확정)
 *   (TOO_SHORT | TOO_LONG | BLOCKED)
 * - PLACE_INVALID · TAXONOMY_INVALID (400): fieldErrors로 필드별 사유 (확정)
 *   분류 code의 INVALID_FORMAT, iconCode의 UNSUPPORTED_VALUE.
 *   장소의 영업 상태 확인·개업 정보 REQUIRED, 확인 시각 미래·없거나 중지된 분류·대표 UNSUPPORTED_VALUE (plasurf-docs #104)
 * - CODE_DUPLICATE (409): 카테고리·레이블 코드 중복. fieldErrors의 code DUPLICATE (확정)
 * - CATEGORY_STILL_PRIMARY (409): 대표로 쓰는 장소가 있어 비활성화 불가. details.affectedPlaceCount (확정)
 * - PLACE_VERSION_CONFLICT (409): 장소 편집 버전이 달라 수정하지 않음 (확정)
 * - PLACE_PHOTO_UPLOAD_UNAVAILABLE (409): 준비되지 않았거나 소비·만료된 사진 업로드 (확정)
 * - ADMIN_INVALID (400): 초대 역할 오류. fieldErrors의 roleCodes REQUIRED·UNSUPPORTED_VALUE·DUPLICATE (확정)
 * - ADMIN_EMAIL_IN_USE (409): 이미 등록된 관리자 이메일. 추가 발송·역할 변경 없이 기존 계정 유지 (확정)
 * - ADMIN_NOT_INVITED (409): 초대 상태가 아닌 계정에 초대 링크 재발급. 계정 상세를 다시 읽는다 (확정)
 * - MODERATION_INVALID (400): 조치 입력 오류 (확정). targetType·actionType의 UNSUPPORTED_VALUE,
 *   reversesActionId의 REQUIRED·NOT_ALLOWED·NOT_FOUND, reason의 REQUIRED·TOO_LONG, reportIds의 NOT_LINKABLE
 * - MODERATION_CONFLICT (409): 이미 제한 중·없거나 삭제된 대상 제한·이미 종료된 제한 해제. 최신 상태를 다시 읽는다 (확정)
 * - fieldErrors의 INVALID_FORMAT(저장할 수 없는 문자): 널 문자·짝 없는 서로게이트 등. PLACE_INVALID·TAXONOMY_INVALID·
 *   MODERATION_INVALID에서 쓴다 (확정). 분류 code의 INVALID_FORMAT은 코드 형식 오류다
 * - IMAGE_INVALID (400): 업로드 발급 거절. contentType의 UNSUPPORTED_TYPE, sizeBytes의 TOO_LARGE (확정)
 *   업로드 뒤의 실패는 상태 조회의 errorCode(UNSUPPORTED_TYPE | TOO_LARGE | PROCESSING_FAILED)로 받는다.
 */
export type KnownErrorCode =
  | 'VALIDATION_FAILED'
  | 'INVALID_CURSOR'
  | 'INVALID_CREDENTIALS'
  | 'SESSION_UNAVAILABLE'
  | 'LOGIN_RATE_LIMITED'
  | 'PASSWORD_RESET_RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_ERROR'
  | 'LINK_INVALID'
  | 'PASSWORD_INVALID'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'PLACE_INVALID'
  | 'TAXONOMY_INVALID'
  | 'CODE_DUPLICATE'
  | 'IMAGE_INVALID'
  | 'ADMIN_INVALID'
  | 'ADMIN_EMAIL_IN_USE'
  | 'ADMIN_NOT_INVITED'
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

/**
 * 400 VALIDATION_FAILED(필드 오류 없음). 화면이 입력 형식을 먼저 검사하므로, 이메일만 받는 요청(초대·재설정 요청)에서
 * 남는 경우는 서버의 이메일 형식 판정이다.
 */
export function isValidationFailed(error: unknown): boolean {
  return isApiError(error) && error.status === 400 && error.code === 'VALIDATION_FAILED';
}
