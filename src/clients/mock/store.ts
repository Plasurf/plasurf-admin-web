import type { LabelType } from '../../domain/taxonomy';
import type { RoleCode } from '../../domain/admin';
import type { BusinessStatus, PlaceRegion } from '../../domain/place';
import { ApiError } from '../errors';

/** mock 백엔드 전체 상태. 데이터 모델의 테이블을 단순화했다. */

export type MockFailureMode = 'none' | 'unavailable';

export interface MockAdminRecord {
  id: string;
  email: string;
  password: string;
  status: 'INVITED' | 'ACTIVE';
  roleCodes: RoleCode[];
  createdAt: string;
  /** 최초 비밀번호 설정을 마친 시각. 이전 mock 데이터에는 없을 수 있다. */
  activatedAt?: string | null;
  /** 최신 초대 메일 시도. resolveAt 전에는 pending으로 보인다. */
  invitationDelivery?: { requestedAt: string; outcome: 'accepted' | 'failed' | 'unknown'; resolveAt: string } | null;
}

/** admin_role_assignments: 역할 부여 한 번이 한 행. 재부여는 새 행 */
export interface MockRoleAssignment {
  id: string;
  adminId: string;
  roleCode: RoleCode;
  /** 초기 시스템 발급(또는 개발 패널)이면 null */
  grantedBy: string | null;
  grantedAt: string;
  revokedBy: string | null;
  revokedAt: string | null;
}

export interface MockSessionRecord {
  id: string;
  adminId: string;
  /** 절대 만료: 로그인부터 8시간 */
  expiresAt: string;
  /** 유휴 만료: 마지막으로 세션 확인을 통과한 요청부터 30분. 이전 mock 데이터에는 없을 수 있다. */
  idleExpiresAt?: string;
  revokedAt: string | null;
}

export type MockTokenPurpose = 'INVITATION' | 'PASSWORD_RESET';

/** admin_account_tokens. mock이라 토큰 원문을 그대로 둔다. */
export interface MockTokenRecord {
  id: string;
  token: string;
  adminId: string;
  purpose: MockTokenPurpose;
  issuedByAdminId: string | null;
  issuedAt: string;
  /** 재설정은 발급부터 30분. 초대는 활성화부터 24시간이고 활성화 전에는 null */
  expiresAt: string | null;
  /** 초대 링크: 발송 접수가 확인돼 쓸 수 있게 된 시각. 재설정은 발급 시각과 같다. */
  activatedAt: string | null;
  /** 초대 링크: 이 발송 시도의 결과와 확정 시각(mock). 확정되면 settled */
  delivery?: { outcome: 'accepted' | 'failed' | 'unknown'; resolveAt: string; settled: boolean };
  consumedAt: string | null;
  revokedAt: string | null;
}

/** 실제로는 발송되지 않는 메일. 개발 패널의 메일함에 보여준다. */
export interface MockEmail {
  id: string;
  to: string;
  tokenId: string;
  sentAt: string;
}

/** 로그인 실패 집계 한 행 (design/authentication.md#로그인-실패-제한의 login_throttles) */
export interface MockLoginThrottle {
  /** 15분 집계 구간의 시작 시각 */
  windowStartedAt: number;
  failureCount: number;
  /** 차단될 때마다 1씩 오른다. 대기시간 = 첫 대기 × 2^(penaltyLevel - 1) */
  penaltyLevel: number;
  blockedUntil: number | null;
  /** 마지막 실패 후 24시간과 blockedUntil 중 늦은 시각. 지나면 행을 지운다(penaltyLevel도 처음으로). */
  expiresAt: number;
}

export interface MockCategoryRecord {
  code: string;
  name: string;
  description: string | null;
  iconCode: string;
  sortOrder: number;
  active: boolean;
}

export interface MockLabelRecord {
  code: string;
  name: string;
  description: string | null;
  type: LabelType;
  active: boolean;
}

/** places + 카테고리·레이블 연결 */
export interface MockPlaceRecord {
  id: string;
  name: string;
  roadAddress: string | null;
  lotAddress: string | null;
  locationDetail: string | null;
  /** 장소 소개. 기능 추가 전에 저장된 장소에는 없을 수 있다. */
  description?: string | null;
  latitude: number;
  longitude: number;
  region: PlaceRegion | null;
  categoryCodes: string[];
  primaryCategoryCode: string;
  labelCodes: string[];
  businessStatus: BusinessStatus;
  businessStatusSource: string | null;
  businessStatusVerifiedAt: string | null;
  openedOn: string | null;
  openingSource: string | null;
  /** 표시 순서대로. 첫 번째가 대표 */
  photoIds: string[];
  /** 편집 버전. 저장할 때마다 1씩 오른다. 이전 mock 데이터에는 없을 수 있어 없으면 1로 본다. */
  version?: number;
  createdAt: string;
  updatedAt: string;
}

/** 장소에 연결된 공용 사진. mock은 줄인 JPEG를 data URL로 둔다. */
export interface MockPhotoRecord {
  id: string;
  url: string;
  source: string | null;
  placeId: string;
  createdAt: string;
}

/** 공용 사진 업로드. 장소에 연결하면 attached가 되고 사진 레코드가 생긴다. */
export interface MockPhotoUploadRecord {
  id: string;
  /** 업로드를 시작한 관리자. 다른 관리자에게는 404 */
  adminId: string;
  status: 'pending' | 'ready' | 'failed' | 'attached';
  errorCode: string | null;
  url: string | null;
  createdAt: string;
  /** 미첨부 기한. 지나면 deleting으로 응답한다. */
  expiresAt: string;
}

/** 회원 프로필 (신고 대상·신고자). 계정 하나가 여러 프로필을 가질 수 있다. */
export interface MockMemberProfile {
  id: string;
  accountId: string;
  username: string;
  nickname: string | null;
  bio: string | null;
  version: number;
  deleted: boolean;
}

/** 신고 대상이 되는 회원 콘텐츠 */
export interface MockContentRecord {
  type: 'post' | 'review';
  id: string;
  ownerProfileId: string;
  placeId: string;
  text: string | null;
  rating: number | null;
  version: number;
  deleted: boolean;
}

export interface MockReportSnapshot {
  id: string;
  targetType: 'profile' | 'post' | 'review';
  targetId: string;
  version: number;
  capturedAt: string;
  content: Record<string, string | number | null>;
  photos: { id: string; url: string }[];
}

export interface MockReport {
  id: string;
  snapshotId: string;
  reporterProfileId: string;
  ownerProfileIdAtReport: string;
  reason: 'spam' | 'harassment' | 'hate' | 'sexualContent' | 'impersonation' | 'other';
  description: string | null;
  createdAt: string;
}

export interface MockModerationAction {
  id: string;
  targetType: 'profile' | 'post' | 'review';
  targetId: string;
  actionType: 'restrictVisibility' | 'releaseVisibility';
  reason: string;
  reportIds: string[];
  reversesActionId: string | null;
  actorAdminId: string;
  createdAt: string;
  endedAt: string | null;
}

export interface MockState {
  admins: MockAdminRecord[];
  roleAssignments: MockRoleAssignment[];
  sessions: MockSessionRecord[];
  /** 브라우저의 관리자 세션 쿠키 역할 */
  currentSessionId: string | null;
  failureMode: MockFailureMode;
  /**
   * 로그인 실패 집계. 키는 `account:<정규화 이메일>`과 `source`(브라우저 하나를 접속 출처 하나로 취급).
   */
  throttles: Record<string, MockLoginThrottle>;
  /**
   * 직전 60분의 비밀번호 재설정 요청 집계. 브라우저 하나를 접속 출처 하나로 취급한다.
   * 대상 이메일은 정규화하며 각 범위의 한도를 통과한 요청만 기록한다.
   */
  resetRequestLog: { source: number[]; byEmail: Record<string, number[]> };
  tokens: MockTokenRecord[];
  outbox: MockEmail[];
  /** 이메일 발송 서비스의 결과를 흉내 낸다. failed면 메일이 나가지 않는다. */
  emailDeliveryOutcome: 'accepted' | 'failed' | 'unknown';
  /** 리버스 지오코딩 공급자 장애를 흉내 낸다. */
  geocodingFailure: boolean;
  /** 사진 변환 실패를 흉내 낸다. */
  photoProcessingFailure: boolean;
  /** 사진 처리가 끝나지 않는 상황(처리 지연)을 흉내 낸다. 끄면 이어서 처리한다. */
  photoProcessingStalled: boolean;
  photos: MockPhotoRecord[];
  photoUploads: MockPhotoUploadRecord[];
  categories: MockCategoryRecord[];
  labels: MockLabelRecord[];
  places: MockPlaceRecord[];
  members: MockMemberProfile[];
  contents: MockContentRecord[];
  snapshots: MockReportSnapshot[];
  reports: MockReport[];
  moderationActions: MockModerationAction[];
}

// v9: 초기 카테고리 11개와 분류 설명·레이블 타입. 이전 상태는 버리고 새 seed로 시작한다.
const STORAGE_KEY = 'plasurf-admin-mock-v10';

export interface MockStoreOptions {
  /** 상태 보존용. 없으면 메모리에만 둔다. */
  storage?: Storage | null;
  latencyMs?: number;
  now?: () => number;
}

export type MockStore = ReturnType<typeof createMockStore>;

export function createMockStore(
  seed: (store: { now: () => number }) => MockState,
  options: MockStoreOptions = {},
  /**
   * 요청마다 먼저 반영할 시간 경과 결과(예: 초대 메일 접수 확인).
   * due는 현재 상태를 바꾸지 않고 반영할 게 있는지만 보고, apply는 update의 draft에서만 바꾼다.
   */
  settle?: { due: (state: MockState, now: number) => boolean; apply: (draft: MockState, now: number) => void },
) {
  const { storage = null, latencyMs = 0, now = Date.now } = options;
  let state: MockState = load() ?? seed({ now });
  const listeners = new Set<() => void>();

  function load(): MockState | null {
    try {
      const raw = storage?.getItem(STORAGE_KEY);
      if (!raw) return null;
      // 저장된 상태에 없는 항목(기능이 추가되기 전에 저장된 경우)은 seed 기본값으로 채운다.
      const { resetRequestLog, ...saved } = JSON.parse(raw) as Partial<Omit<MockState, 'resetRequestLog'>> & {
        resetRequestLog?: Partial<MockState['resetRequestLog']> & { requester?: number[] };
      };
      const loaded = { ...seed({ now }), ...saved };
      // 예전 형식(연속 실패 수만 센 집계)은 버린다.
      if (Object.values(loaded.throttles ?? {}).some((t) => !('penaltyLevel' in t))) loaded.throttles = {};
      if (resetRequestLog) {
        loaded.resetRequestLog = {
          source: resetRequestLog.source ?? resetRequestLog.requester ?? [],
          byEmail: resetRequestLog.byEmail ?? {},
        };
      }
      return loaded;
    } catch {
      return null;
    }
  }

  /** 초안 복사본을 바꾼 뒤 한 번에 반영한다(트랜잭션 흉내). 던지면 반영하지 않는다. */
  function update(mutate: (draft: MockState) => void) {
    const draft = structuredClone(state);
    mutate(draft);
    state = draft;
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // 저장 실패는 무시하고 메모리 상태로 계속한다.
    }
    listeners.forEach((listener) => listener());
  }

  return {
    now,
    iso: (ms: number = now()) => new Date(ms).toISOString(),
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update,
    reset() {
      update((draft) => {
        Object.assign(draft, seed({ now }));
      });
    },
    /** 네트워크 지연과 장애 주입 */
    async respond() {
      if (latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, latencyMs));
      // 서버 밖에서 일어난 일(발송 결과 수신 등)은 장애와 무관하게 먼저 반영한다.
      if (settle?.due(state, now())) update((draft) => settle.apply(draft, now()));
      if (state.failureMode === 'unavailable') {
        throw new ApiError(503, 'SERVICE_UNAVAILABLE', '일시적인 문제가 발생했습니다.');
      }
    },
  };
}
