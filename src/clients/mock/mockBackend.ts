import { createAdminsApi } from './adminsApi';
import { createAuthApi, seedAuthState } from './authApi';
import { SEED_CATEGORIES, SEED_LABELS, seedPlaces } from './catalogSeed';
import { createModerationApi } from './moderationApi';
import { seedModeration } from './moderationSeed';
import { createPlacesApi, type ImageProcessor } from './placesApi';
import { createMockStore, type MockFailureMode, type MockState, type MockStoreOptions } from './store';
import { createTaxonomyApi } from './taxonomyApi';

/**
 * 관리자 API를 흉내 내는 메모리 백엔드.
 * 정책 규칙을 가능한 범위에서 재현하고, 개발용 패널에서 상태를 바꿀 수 있게 한다.
 */

export { MOCK_COMMON_PASSWORDS, MOCK_PASSWORD, mockTokenPath, mockTokenStatus } from './authApi';
export type { MockFailureMode, MockState } from './store';

function seedState({ now }: { now: () => number }): MockState {
  return {
    ...seedAuthState(now()),
    failureMode: 'none',
    geocodingFailure: false,
    photoProcessingFailure: false,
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
  const store = createMockStore(seedState, options);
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
      reset: store.reset,
    },
  };
}
