import type { ReportTargetType } from '../../domain/moderation';
import { createAdminsApi } from './adminsApi';
import { createAuthApi } from './authApi';
import { seedAuthState } from './authSeed';
import { hasDueInvitations, settleInvitations } from './authTokens';
import { SEED_CATEGORIES, SEED_LABELS, seedPlaces } from './catalogSeed';
import { createModerationApi, findActiveRestriction } from './moderationApi';
import { seedModeration } from './moderationSeed';
import { createPlacesApi, type ImageProcessor } from './placesApi';
import { createMockStore, type MockFailureMode, type MockState, type MockStoreOptions } from './store';
import { createTaxonomyApi } from './taxonomyApi';

/**
 * 관리자 API를 흉내 내는 메모리 백엔드.
 * 정책 규칙을 가능한 범위에서 재현하고, 개발용 패널에서 상태를 바꿀 수 있게 한다.
 */

export { MOCK_COMMON_PASSWORDS } from './authApi';
export { MOCK_PASSWORD } from './authSeed';
export { mockTokenPath, mockTokenStatus } from './authTokens';
export type { MockFailureMode, MockState } from './store';

function seedState({ now }: { now: () => number }): MockState {
  return {
    ...seedAuthState(now()),
    failureMode: 'none',
    geocodingFailure: false,
    photoProcessingFailure: false,
    photoProcessingStalled: false,
    photos: [],
    photoUploads: [],
    categories: structuredClone(SEED_CATEGORIES),
    labels: structuredClone(SEED_LABELS),
    places: seedPlaces(now()),
    ...seedModeration(now()),
  };
}

export type MockBackend = ReturnType<typeof createMockBackend>;

const unsupportedProcessor: ImageProcessor = () => Promise.reject(new Error('이미지 변환기가 없습니다.'));

export function createMockBackend({
  processImage = unsupportedProcessor,
  processingDelayMs = 0,
  ...options
}: MockStoreOptions & { processImage?: ImageProcessor; processingDelayMs?: number } = {}) {
  const store = createMockStore(seedState, options, { due: hasDueInvitations, apply: settleInvitations });
  const auth = createAuthApi(store);

  return {
    getState: store.getState,
    subscribe: store.subscribe,
    auth: auth.api,
    adminAccounts: createAdminsApi(store),
    places: createPlacesApi(store, processImage, processingDelayMs),
    taxonomy: createTaxonomyApi(store),
    moderation: createModerationApi(store),
    dev: {
      ...auth.dev,
      setFailureMode(mode: MockFailureMode) {
        store.update((draft) => {
          draft.failureMode = mode;
        });
      },
      setGeocodingFailure(enabled: boolean) {
        store.update((draft) => {
          draft.geocodingFailure = enabled;
        });
      },
      setEmailDeliveryOutcome(outcome: MockState['emailDeliveryOutcome']) {
        store.update((draft) => {
          draft.emailDeliveryOutcome = outcome;
        });
      },
      setPhotoProcessingFailure(enabled: boolean) {
        store.update((draft) => {
          draft.photoProcessingFailure = enabled;
        });
      },
      setPhotoProcessingStalled(enabled: boolean) {
        store.update((draft) => {
          draft.photoProcessingStalled = enabled;
        });
      },
      /** 다른 관리자가 이 장소를 먼저 고친 상황을 만든다(이름·상세 위치·레이블을 바꾸고 버전을 올림). */
      simulateConcurrentPlaceEdit(placeId: string) {
        store.update((draft) => {
          const place = draft.places.find((p) => p.id === placeId);
          if (!place) return;
          if (!place.name.endsWith(' (본점)')) place.name = `${place.name} (본점)`;
          place.locationDetail = '다른 관리자가 고친 상세 위치';
          if (!place.labelCodes.includes('parking')) place.labelCodes = [...place.labelCodes, 'parking'];
          place.version = (place.version ?? 1) + 1;
          place.updatedAt = new Date().toISOString();
        });
      },
      /**
       * 다른 관리자가 이 대상을 먼저 처리한 상황을 만든다. 적용 중인 제한이 있으면 해제하고, 없으면 제한한다.
       * 조치 작성 화면에서 저장하면 409 MODERATION_CONFLICT가 난다.
       */
      simulateConcurrentModeration(targetType: ReportTargetType, targetId: string) {
        store.update((draft) => {
          const owner = draft.admins.find((a) => a.roleCodes.includes('OWNER'))!;
          const at = new Date().toISOString();
          const active = findActiveRestriction(draft, targetType, targetId);
          if (active) active.endedAt = at;
          draft.moderationActions.push({
            id: crypto.randomUUID(),
            targetType,
            targetId,
            actionType: active ? 'releaseVisibility' : 'restrictVisibility',
            reason: '다른 관리자가 먼저 기록한 조치(mock)',
            reportIds: [],
            reversesActionId: active?.id ?? null,
            actorAdminId: owner.id,
            createdAt: at,
            endedAt: null,
          });
        });
      },
      reset: store.reset,
    },
  };
}
