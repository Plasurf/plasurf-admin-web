import { checkImageFile } from '../../domain/image';
import { ImageRejectedError } from './imageProcessing';
import {
  PLACE_PHOTO_MAX,
  type AdminPlace,
  type AdminPlaceSummary,
  type CategoryRef,
  type LabelRef,
  type PhotoUploadStatus,
  type PlacePhoto,
  type PlacePhotoUpload,
  type PlaceSearchParams,
  type PlaceWrite,
} from '../../domain/place';
import {
  LOCATION_DETAIL_MAX_LENGTH,
  PLACE_DESCRIPTION_MAX_LENGTH,
  PLACE_NAME_MAX_LENGTH,
  businessVerificationProblem,
  isValidLatitude,
  isValidLongitude,
  todayInKorea,
} from '../../domain/placeRules';
import {
  hasUnstorableChar,
  UNSTORABLE_CHAR_CODE,
  normalizeAddress,
  normalizeOptionalText,
  normalizeText,
  textLength,
} from '../../domain/text';
import { ApiError, type ApiFieldError } from '../errors';
import type { PageParams } from '../ports/common';
import { requirePermission } from './authSession';
import { mockReverseGeocode } from './geocoding';
import { paginate } from './paginate';
import type { MockPhotoRecord, MockPhotoUploadRecord, MockPlaceRecord, MockState, MockStore } from './store';

const notFound = () => new ApiError(404, 'NOT_FOUND', '장소를 찾을 수 없습니다.');

function categoryRef(state: MockState, code: string): CategoryRef {
  const category = state.categories.find((c) => c.code === code);
  return { code, name: category?.name ?? code, iconCode: category?.iconCode ?? 'map-pin' };
}

function labelRef(state: MockState, code: string): LabelRef {
  return { code, name: state.labels.find((l) => l.code === code)?.name ?? code };
}

function toSummary(record: MockPlaceRecord, state: MockState): AdminPlaceSummary {
  return {
    id: record.id,
    name: record.name,
    roadAddress: record.roadAddress,
    lotAddress: record.lotAddress,
    region: record.region,
    position: { latitude: record.latitude, longitude: record.longitude },
    primaryCategory: categoryRef(state, record.primaryCategoryCode),
    businessStatus: record.businessStatus,
    businessStatusVerifiedAt: record.businessStatusVerifiedAt,
    photo: placePhotos(record, state)[0] ?? null,
  };
}

function placePhotos(record: MockPlaceRecord, state: MockState): PlacePhoto[] {
  return record.photoIds.flatMap((id) => {
    const photo = state.photos.find((p) => p.id === id);
    return photo ? [{ id: photo.id, url: photo.url, source: photo.source }] : [];
  });
}

function toAdminPlace(record: MockPlaceRecord, state: MockState): AdminPlace {
  // 대표 카테고리를 앞에 두고 나머지는 카테고리 표시 순서대로
  const order = (code: string) => state.categories.find((c) => c.code === code)?.sortOrder ?? 0;
  const categoryCodes = [
    record.primaryCategoryCode,
    ...record.categoryCodes.filter((c) => c !== record.primaryCategoryCode).sort((a, b) => order(a) - order(b)),
  ];
  return {
    place: {
      id: record.id,
      name: record.name,
      roadAddress: record.roadAddress,
      lotAddress: record.lotAddress,
      locationDetail: record.locationDetail,
      description: record.description ?? null,
      position: { latitude: record.latitude, longitude: record.longitude },
      region: record.region,
      primaryCategory: categoryRef(state, record.primaryCategoryCode),
      categories: categoryCodes.map((code) => categoryRef(state, code)),
      labels: record.labelCodes.map((code) => labelRef(state, code)),
      businessStatus: record.businessStatus,
      photos: placePhotos(record, state),
    },
    businessStatusSource: record.businessStatusSource,
    businessStatusVerifiedAt: record.businessStatusVerifiedAt,
    openedOn: record.openedOn,
    openingSource: record.openingSource,
    version: String(record.version ?? 1),
    updatedAt: record.updatedAt,
  };
}

type Draft = Omit<
  MockPlaceRecord,
  'id' | 'region' | 'createdAt' | 'updatedAt' | 'latitude' | 'longitude' | 'version'
> & {
  latitude: number | null;
  longitude: number | null;
};

/** 수정은 보낸 필드만 반영한다. 문자열은 공통 입력 기준으로 정규화하고 비면 null로 둔다. */
function applyWrite(base: Draft, write: PlaceWrite): Draft {
  const next = { ...base };
  if (write.name !== undefined) next.name = normalizeText(write.name);
  if (write.position !== undefined) {
    next.latitude = write.position.latitude;
    next.longitude = write.position.longitude;
  }
  if (write.categoryCodes !== undefined) next.categoryCodes = [...new Set(write.categoryCodes)];
  if (write.primaryCategoryCode !== undefined) next.primaryCategoryCode = write.primaryCategoryCode;
  if (write.labelCodes !== undefined) next.labelCodes = [...new Set(write.labelCodes)];
  if (write.roadAddress !== undefined) next.roadAddress = normalizeAddress(write.roadAddress);
  if (write.lotAddress !== undefined) next.lotAddress = normalizeAddress(write.lotAddress);
  if (write.locationDetail !== undefined) next.locationDetail = normalizeOptionalText(write.locationDetail);
  if (write.description !== undefined) next.description = normalizeOptionalText(write.description);
  if (write.businessStatus !== undefined) next.businessStatus = write.businessStatus;
  if (write.businessStatusSource !== undefined)
    next.businessStatusSource = normalizeOptionalText(write.businessStatusSource);
  if (write.businessStatusVerifiedAt !== undefined) next.businessStatusVerifiedAt = write.businessStatusVerifiedAt;
  if (write.openedOn !== undefined) next.openedOn = write.openedOn;
  if (write.openingSource !== undefined) next.openingSource = normalizeOptionalText(write.openingSource);
  return next;
}

/** 문자열을 유니코드 코드 포인트 순서로 비교한다(로캘 정렬이 아님). */
function byCodePoint(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i += 1) {
    const diff = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!;
    if (diff !== 0) return diff;
  }
  return x.length - y.length;
}

const PLACE_TEXT_FIELDS = [
  'name',
  'description',
  'roadAddress',
  'lotAddress',
  'locationDetail',
  'businessStatusSource',
  'openingSource',
] as const satisfies readonly (keyof PlaceWrite)[];

const BUSINESS_STATUSES: readonly string[] = ['operating', 'temporarilyClosed', 'closed'];
const CODE_PATTERN = /^[a-z][a-z0-9_]{1,31}$/;

/** 같은 field·code는 한 번만 */
function fieldErrorList() {
  const errors: ApiFieldError[] = [];
  const push = (field: string, code: string) => {
    if (!errors.some((e) => e.field === field && e.code === code)) errors.push({ field, code });
  };
  return { errors, push };
}

function invalid(errors: ApiFieldError[]): ApiError {
  return new ApiError(400, 'PLACE_INVALID', '입력값을 확인해 주세요.', { fieldErrors: errors });
}

function validationFailed(): ApiError {
  return new ApiError(400, 'VALIDATION_FAILED', '요청 형식이 올바르지 않습니다.');
}

/**
 * 요청 본문만으로 판단할 수 있는 값 오류. 수정에서는 장소 조회·편집 버전 비교보다 먼저 검사한다.
 * 기준: design/api/admin.md#장소-등록수정-입력과-응답, #공용-장소-수정 (plasurf-docs #104·#110·#112)
 */
function requestErrors(write: PlaceWrite, now: number): ApiFieldError[] {
  const { errors, push } = fieldErrorList();

  // 저장할 수 없는 문자는 고치지 않고 거절한다(공통 입력 기준).
  for (const field of PLACE_TEXT_FIELDS) {
    if (hasUnstorableChar(write[field])) push(field, UNSTORABLE_CHAR_CODE);
  }
  if (write.photos?.some((p) => 'uploadId' in p && hasUnstorableChar(p.source))) push('photos', UNSTORABLE_CHAR_CODE);

  if (write.name !== undefined) {
    const name = normalizeText(write.name);
    if (!name) push('name', 'REQUIRED');
    else if (textLength(name) > PLACE_NAME_MAX_LENGTH) push('name', 'TOO_LONG');
  }
  if (write.position && (!isValidLatitude(write.position.latitude) || !isValidLongitude(write.position.longitude))) {
    push('position', 'OUT_OF_RANGE');
  }

  if (write.categoryCodes !== undefined) {
    if (write.categoryCodes.length === 0) push('categoryCodes', 'REQUIRED');
    if (write.categoryCodes.some((c) => !CODE_PATTERN.test(c))) push('categoryCodes', 'UNSUPPORTED_VALUE');
    if (new Set(write.categoryCodes).size !== write.categoryCodes.length) push('categoryCodes', 'DUPLICATE');
  }
  if (write.labelCodes !== undefined) {
    if (write.labelCodes.some((c) => !CODE_PATTERN.test(c))) push('labelCodes', 'UNSUPPORTED_VALUE');
    if (new Set(write.labelCodes).size !== write.labelCodes.length) push('labelCodes', 'DUPLICATE');
  }
  if (write.primaryCategoryCode !== undefined && !CODE_PATTERN.test(write.primaryCategoryCode)) {
    push('primaryCategoryCode', 'UNSUPPORTED_VALUE');
  }

  if (write.locationDetail && textLength(write.locationDetail) > LOCATION_DETAIL_MAX_LENGTH) {
    push('locationDetail', 'TOO_LONG');
  }
  if (write.description && textLength(write.description) > PLACE_DESCRIPTION_MAX_LENGTH)
    push('description', 'TOO_LONG');

  if (write.businessStatus !== undefined && !BUSINESS_STATUSES.includes(write.businessStatus)) {
    push('businessStatus', 'UNSUPPORTED_VALUE');
  }
  if (
    write.businessStatusSource !== undefined &&
    write.businessStatusSource !== null &&
    !normalizeText(write.businessStatusSource)
  ) {
    push('businessStatusSource', 'REQUIRED');
  }
  if (write.businessStatusVerifiedAt && Date.parse(write.businessStatusVerifiedAt) > now) {
    push('businessStatusVerifiedAt', 'UNSUPPORTED_VALUE');
  }
  // 확인된 실제 개업일만 받는다. 한국 날짜 기준 오늘보다 늦으면 거절한다.
  if (write.openedOn && write.openedOn > todayInKorea(now)) push('openedOn', 'UNSUPPORTED_VALUE');

  if (write.photos) {
    if (write.photos.length > PLACE_PHOTO_MAX) push('photos', 'TOO_MANY');
    const keys = write.photos.map((p) => ('photoId' in p ? `p:${p.photoId}` : `u:${p.uploadId}`));
    if (new Set(keys).size !== keys.length) push('photos', 'DUPLICATE');
  }
  return errors;
}

/** 저장된 장소·분류 상태가 있어야 판단할 수 있는 값 오류. 수정에서는 편집 버전이 일치한 뒤 검사한다. */
function stateErrors(next: Draft, write: PlaceWrite, previous: MockPlaceRecord | null, state: MockState, now: number) {
  const { errors, push } = fieldErrorList();

  // 새로 붙이는 분류는 있고 사용 중이어야 한다. 이미 붙어 있던 중지 분류는 유지할 수 있다.
  const usable = (code: string, before: string[], known: { code: string; active: boolean }[]) => {
    const item = known.find((k) => k.code === code);
    return !!item && (item.active || before.includes(code));
  };
  const checkCodes = (field: string, codes: string[], before: string[], known: { code: string; active: boolean }[]) => {
    if (codes.some((code) => !usable(code, before, known))) push(field, 'UNSUPPORTED_VALUE');
  };
  checkCodes('categoryCodes', next.categoryCodes, previous?.categoryCodes ?? [], state.categories);
  checkCodes('labelCodes', next.labelCodes, previous?.labelCodes ?? [], state.labels);
  if (
    !next.categoryCodes.includes(next.primaryCategoryCode) ||
    (next.primaryCategoryCode !== previous?.primaryCategoryCode &&
      !usable(next.primaryCategoryCode, [], state.categories))
  ) {
    push('primaryCategoryCode', 'UNSUPPORTED_VALUE');
  }

  // 저장된 영업 상태 확인 정보는 null로 지울 수 없다. 둘 다 비어 있으면 null을 보내도 빈 상태를 유지한다.
  if (write.businessStatusSource === null && previous?.businessStatusSource) push('businessStatusSource', 'REQUIRED');
  if (write.businessStatusVerifiedAt === null && previous?.businessStatusVerifiedAt) {
    push('businessStatusVerifiedAt', 'REQUIRED');
  }
  // 영업 상태 확인 정보: 없는 값마다 REQUIRED (미래 확인 시각은 requestErrors에서 거절)
  const business = businessVerificationProblem({
    status: next.businessStatus,
    previousStatus: previous?.businessStatus ?? null,
    source: next.businessStatusSource,
    verifiedAt: next.businessStatusVerifiedAt,
    verificationProvided: write.businessStatusSource !== undefined || write.businessStatusVerifiedAt !== undefined,
    now,
  });
  if (business && business !== 'FUTURE_DATETIME') {
    // 상태를 바꾸는데 확인 정보를 새로 보내지 않았으면 둘 다 없는 것으로 본다.
    const sent = write.businessStatusSource !== undefined || write.businessStatusVerifiedAt !== undefined;
    if (!sent || !next.businessStatusSource) push('businessStatusSource', 'REQUIRED');
    if (!sent || !next.businessStatusVerifiedAt) push('businessStatusVerifiedAt', 'REQUIRED');
  }

  // 개업일과 출처: 변경 후 한쪽만 남으면 값이 없는 쪽에 REQUIRED
  if (!!next.openedOn !== !!next.openingSource) push(next.openedOn ? 'openingSource' : 'openedOn', 'REQUIRED');
  // 수정에서 저장된 개업일과 다른 날짜를 보내면 같은 요청에 출처도 있어야 한다. 같은 날짜면 생략할 수 있다 (plasurf-docs #128).
  if (previous && typeof write.openedOn === 'string' && write.openedOn !== previous.openedOn) {
    if (write.openingSource === undefined) push('openingSource', 'REQUIRED');
  }

  // photoId는 이 장소에 연결된 사진만
  for (const item of write.photos ?? []) {
    if ('photoId' in item && !previous?.photoIds.includes(item.photoId)) push('photos', 'UNKNOWN_PHOTO');
  }
  return errors;
}

/** 업로드한 이미지를 표시용으로 변환한다. 브라우저 밖(테스트)에서는 다른 구현을 넣는다. */
export type ImageProcessor = (file: Blob) => Promise<string>;

/** 업로드를 장소에 연결할 수 있는 기한 (프로토타입 임시값) */
const UPLOAD_ATTACH_TTL_MS = 24 * 60 * 60 * 1000;

export function createPlacesApi(store: MockStore, processImage: ImageProcessor, processingDelayMs = 0) {
  const { now, iso } = store;

  function geocode(latitude: number, longitude: number) {
    // 공급자 장애면 행정구역을 비워 두고 저장한다. 실제 서버는 나중에 다시 조회한다.
    return store.getState().geocodingFailure ? null : mockReverseGeocode({ latitude, longitude });
  }

  /** 업로드 상태. 미첨부 기한이 지나면 정리 대기(deleting)로 본다. */
  function uploadStatus(upload: MockPhotoUploadRecord): PhotoUploadStatus {
    if (upload.status !== 'attached' && Date.parse(upload.expiresAt) <= now()) return 'deleting';
    return upload.status;
  }

  function save(next: Draft, write: PlaceWrite, previous: MockPlaceRecord | null): MockPlaceRecord {
    const state = store.getState();
    const errors = stateErrors(next, write, previous, state, now());
    if (errors.length) throw invalid(errors);

    // 새 사진은 만료되지 않은 ready 업로드만 연결할 수 있다.
    const newPhotos: MockPhotoRecord[] = [];
    let photoIds = previous?.photoIds ?? [];
    if (write.photos) {
      photoIds = write.photos.map((item) => {
        if ('photoId' in item) return item.photoId;
        const upload = state.photoUploads.find((u) => u.id === item.uploadId);
        if (!upload || uploadStatus(upload) !== 'ready') {
          throw new ApiError(409, 'PLACE_PHOTO_UPLOAD_UNAVAILABLE', '연결할 수 없는 사진 업로드가 있습니다.', {
            details: { uploadId: item.uploadId },
          });
        }
        const photo: MockPhotoRecord = {
          id: crypto.randomUUID(),
          url: upload.url!,
          source: item.source ? normalizeText(item.source) || null : null,
          placeId: '',
          createdAt: iso(),
        };
        newPhotos.push(photo);
        return photo.id;
      });
    }
    const latitude = next.latitude!;
    const longitude = next.longitude!;
    const moved = !previous || previous.latitude !== latitude || previous.longitude !== longitude;
    const record: MockPlaceRecord = {
      ...next,
      latitude,
      longitude,
      id: previous?.id ?? crypto.randomUUID(),
      // 좌표가 바뀌면 이전 좌표의 행정구역을 새 조회 결과로 교체한다.
      region: moved ? geocode(latitude, longitude) : previous.region,
      photoIds,
      version: previous ? (previous.version ?? 1) + 1 : 1,
      createdAt: previous?.createdAt ?? iso(),
      updatedAt: iso(),
    };
    store.update((draft) => {
      const index = draft.places.findIndex((p) => p.id === record.id);
      if (index >= 0) draft.places[index] = record;
      else draft.places.push(record);
      // 목록에서 빠진 사진은 삭제 작업에 등록한다(mock은 바로 지운다). 새 사진을 연결하고 업로드를 소비한다.
      const removed = previous?.photoIds.filter((id) => !record.photoIds.includes(id)) ?? [];
      draft.photos = draft.photos.filter((p) => !removed.includes(p.id));
      draft.photos.push(...newPhotos.map((p) => ({ ...p, placeId: record.id })));
      for (const item of write.photos ?? []) {
        if (!('uploadId' in item)) continue;
        const upload = draft.photoUploads.find((u) => u.id === item.uploadId);
        if (upload) upload.status = 'attached';
      }
    });
    return record;
  }

  return {
    async search(params: PlaceSearchParams & PageParams) {
      await store.respond();
      requirePermission(store, 'places:manage');
      const state = store.getState();
      const term = params.q ? normalizeText(params.q).toLowerCase() : '';
      // 회원 API의 폐업 제외 필터는 적용하지 않는다.
      const matched = state.places
        .filter((p) => !params.businessStatus || p.businessStatus === params.businessStatus)
        .filter((p) => !params.primaryCategoryCode || p.primaryCategoryCode === params.primaryCategoryCode)
        .filter(
          (p) => !term || p.name.toLowerCase().includes(term) || (p.roadAddress ?? '').toLowerCase().includes(term),
        )
        // 이름의 유니코드 코드 포인트 순서, 같으면 ID 순 (design/api/admin.md 장소 검색)
        .sort((a, b) => byCodePoint(a.name, b.name) || byCodePoint(a.id, b.id));
      return paginate(
        matched.map((p) => toSummary(p, state)),
        params,
      );
    },

    async get(placeId: string): Promise<AdminPlace> {
      await store.respond();
      requirePermission(store, 'places:manage');
      const state = store.getState();
      const record = state.places.find((p) => p.id === placeId);
      if (!record) throw notFound();
      return toAdminPlace(record, state);
    },

    async create(write: PlaceWrite): Promise<AdminPlace> {
      await store.respond();
      requirePermission(store, 'places:manage');
      // 등록 필수 필드 누락은 요청 형식 오류(fieldErrors 없음)
      if (
        write.name === undefined ||
        write.position == null ||
        write.position.latitude == null ||
        write.position.longitude == null ||
        write.categoryCodes === undefined ||
        write.primaryCategoryCode === undefined
      ) {
        throw validationFailed();
      }
      const errors = requestErrors(write, now());
      if (errors.length) throw invalid(errors);
      const empty: Draft = {
        name: '',
        latitude: null,
        longitude: null,
        roadAddress: null,
        lotAddress: null,
        locationDetail: null,
        description: null,
        categoryCodes: [],
        primaryCategoryCode: '',
        labelCodes: [],
        // 확인된 별도 영업 상태가 없으면 영업 중 기본값
        businessStatus: 'operating',
        businessStatusSource: null,
        businessStatusVerifiedAt: null,
        openedOn: null,
        openingSource: null,
        photoIds: [],
      };
      const record = save(applyWrite(empty, write), write, null);
      return toAdminPlace(record, store.getState());
    },

    /** PATCH /places/{placeId}: expectedVersion 필수. 다르면 409 PLACE_VERSION_CONFLICT, 아무것도 바꾸지 않는다. */
    async update(placeId: string, write: PlaceWrite & { expectedVersion?: string }): Promise<AdminPlace> {
      await store.respond();
      requirePermission(store, 'places:manage');
      // 요청 형식 → 본문만으로 판단할 수 있는 값 오류 → 장소 조회 → 편집 버전 → 저장 상태가 필요한 검증
      if (!write.expectedVersion) throw validationFailed();
      if (write.position && (write.position.latitude == null || write.position.longitude == null)) {
        throw validationFailed();
      }
      const errors = requestErrors(write, now());
      if (errors.length) throw invalid(errors);
      const previous = store.getState().places.find((p) => p.id === placeId);
      if (!previous) throw notFound();
      if (write.expectedVersion !== String(previous.version ?? 1)) {
        throw new ApiError(409, 'PLACE_VERSION_CONFLICT', '다른 관리자가 먼저 이 장소를 수정했습니다.');
      }
      const record = save(applyWrite(previous, write), write, previous);
      return toAdminPlace(record, store.getState());
    },
    /** POST /place-photo-uploads: 형식·용량을 먼저 확인하고 업로드 주소를 발급한다. */
    async createPhotoUpload(input: { contentType: string; sizeBytes: number }) {
      await store.respond();
      const admin = requirePermission(store, 'places:manage');
      const problem = checkImageFile({ name: '', type: input.contentType, size: input.sizeBytes });
      if (problem) {
        const field = problem === 'TOO_LARGE' ? 'sizeBytes' : 'contentType';
        throw new ApiError(400, 'IMAGE_INVALID', '사용할 수 없는 이미지입니다.', {
          fieldErrors: [{ field, code: problem }],
        });
      }
      const upload: MockPhotoUploadRecord = {
        id: crypto.randomUUID(),
        adminId: admin.id,
        status: 'pending',
        errorCode: null,
        url: null,
        createdAt: iso(),
        expiresAt: iso(now() + UPLOAD_ATTACH_TTL_MS),
      };
      store.update((draft) => {
        draft.photoUploads.push(upload);
      });
      return {
        uploadId: upload.id,
        status: upload.status,
        upload: {
          method: 'PUT',
          url: `mock-upload://${upload.id}`,
          headers: { 'Content-Type': input.contentType },
          expiresAt: iso(now() + 15 * 60 * 1000),
        },
      };
    },

    /**
     * 발급한 주소로 원본을 보내는 단계(저장소 PUT)를 흉내 낸다. 변환은 뒤에서 진행되고
     * processed가 끝나면 ready 또는 failed가 된다.
     */
    async transferPhotoUpload(uploadId: string, file: Blob): Promise<{ processed: Promise<void> }> {
      const processed = (async () => {
        if (processingDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, processingDelayMs));
        // 처리 지연을 켜 두는 동안은 끝내지 않는다(pending 유지).
        while (store.getState().photoProcessingStalled) await new Promise((resolve) => setTimeout(resolve, 200));
        let url: string | null = null;
        let errorCode: string | null = null;
        try {
          if (store.getState().photoProcessingFailure) throw new Error('장애 주입');
          url = await processImage(file);
        } catch (error) {
          // 애니메이션·픽셀 상한 초과는 서버 판정 코드, 그 밖의 해독·변환 실패는 PROCESSING_FAILED
          errorCode = error instanceof ImageRejectedError ? error.code : 'PROCESSING_FAILED';
        }
        store.update((draft) => {
          const upload = draft.photoUploads.find((u) => u.id === uploadId);
          if (!upload || upload.status !== 'pending') return;
          upload.status = url ? 'ready' : 'failed';
          upload.url = url;
          upload.errorCode = errorCode;
        });
      })();
      return { processed };
    },

    /** GET /place-photo-uploads/{uploadId}: 업로드를 시작한 관리자만 조회한다. */
    async getPhotoUpload(uploadId: string): Promise<PlacePhotoUpload> {
      await store.respond();
      const admin = requirePermission(store, 'places:manage');
      const upload = store.getState().photoUploads.find((u) => u.id === uploadId && u.adminId === admin.id);
      if (!upload) throw new ApiError(404, 'NOT_FOUND', '업로드를 찾을 수 없습니다.');
      const status = uploadStatus(upload);
      return {
        uploadId: upload.id,
        status,
        errorCode: status === 'failed' ? upload.errorCode : null,
        previewUrl: status === 'ready' ? upload.url : null,
      };
    },
  };
}
