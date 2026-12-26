import { z } from 'zod';
import { fromKstInput, toKstInput } from '../../components/format';
import {
  PLACE_PHOTO_MAX,
  type AdminPlace,
  type BusinessStatus,
  type PlacePhotoWrite,
  type PlaceWrite,
} from '../../domain/place';
import {
  LOCATION_DETAIL_MAX_LENGTH,
  PLACE_DESCRIPTION_MAX_LENGTH,
  PLACE_NAME_MAX_LENGTH,
  businessVerificationProblem,
  isValidLatitude,
  isValidLongitude,
  openingProblem,
  todayInKorea,
} from '../../domain/placeRules';
import {
  hasUnstorableChar,
  UNSTORABLE_CHAR_CODE,
  normalizeAddress,
  UNSTORABLE_CHAR_MESSAGE,
  normalizeOptionalText,
  normalizeText,
  textLength,
} from '../../domain/text';

/** 화면 입력값. 숫자·시각도 입력 그대로 문자열로 둔다. */
export interface PlaceFormValues {
  name: string;
  latitude: string;
  longitude: string;
  roadAddress: string;
  lotAddress: string;
  locationDetail: string;
  description: string;
  categoryCodes: string[];
  primaryCategoryCode: string | null;
  labelCodes: string[];
  businessStatus: BusinessStatus;
  businessStatusSource: string;
  /** datetime-local, 한국 시간 */
  businessStatusVerifiedAt: string;
  openedOn: string;
  openingSource: string;
  /** 표시 순서대로. 첫 번째가 대표 */
  photos: FormPhoto[];
}

/** 폼의 사진 항목: 이미 연결된 사진 또는 처리가 끝난(ready) 새 업로드 */
export type FormPhoto =
  | { kind: 'existing'; photoId: string; url: string; source: string | null }
  | { kind: 'new'; uploadId: string; url: string; source: string };

export const formPhotoKey = (photo: FormPhoto) => (photo.kind === 'existing' ? photo.photoId : photo.uploadId);

function toPhotoWrites(photos: FormPhoto[]): PlacePhotoWrite[] {
  return photos.map((p) => {
    if (p.kind === 'existing') return { photoId: p.photoId };
    const source = normalizeOptionalText(p.source);
    return source ? { uploadId: p.uploadId, source } : { uploadId: p.uploadId };
  });
}

export function toFormValues(original: AdminPlace | null): PlaceFormValues {
  if (!original) {
    return {
      name: '',
      latitude: '',
      longitude: '',
      roadAddress: '',
      lotAddress: '',
      locationDetail: '',
      description: '',
      categoryCodes: [],
      primaryCategoryCode: null,
      labelCodes: [],
      businessStatus: 'operating',
      businessStatusSource: '',
      businessStatusVerifiedAt: '',
      openedOn: '',
      openingSource: '',
      photos: [],
    };
  }
  const { place } = original;
  return {
    name: place.name,
    latitude: String(place.position.latitude),
    longitude: String(place.position.longitude),
    roadAddress: place.roadAddress ?? '',
    lotAddress: place.lotAddress ?? '',
    locationDetail: place.locationDetail ?? '',
    description: place.description ?? '',
    categoryCodes: place.categories.map((c) => c.code),
    primaryCategoryCode: place.primaryCategory.code,
    labelCodes: place.labels.map((l) => l.code),
    businessStatus: place.businessStatus,
    businessStatusSource: original.businessStatusSource ?? '',
    businessStatusVerifiedAt: toKstInput(original.businessStatusVerifiedAt),
    openedOn: original.openedOn ?? '',
    openingSource: original.openingSource ?? '',
    photos: original.place.photos.map((p) => ({ kind: 'existing', photoId: p.id, url: p.url, source: p.source })),
  };
}

function parseCoordinate(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : Number.NaN;
}

/** "37.5446, 127.0473"처럼 붙여 넣은 좌표를 위도·경도로 나눈다. */
export function parseCoordinatePair(text: string): { latitude: string; longitude: string } | null {
  const match = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
  return match ? { latitude: match[1]!, longitude: match[2]! } : null;
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((v) => b.includes(v));

function verificationChanged(values: PlaceFormValues, original: AdminPlace | null): boolean {
  const source = normalizeOptionalText(values.businessStatusSource);
  const verifiedAt = fromKstInput(values.businessStatusVerifiedAt);
  if (!original) return !!source || !!verifiedAt;
  return (
    source !== original.businessStatusSource ||
    verifiedAt !== (original.businessStatusVerifiedAt && toMinute(original.businessStatusVerifiedAt))
  );
}

/** 입력이 분 단위라 원래 값도 분 단위로 맞춰 비교한다. */
function toMinute(iso: string): string | null {
  return fromKstInput(toKstInput(iso));
}

const BUSINESS_MESSAGES: Record<string, string> = {
  VERIFICATION_PAIR_REQUIRED: '확인 출처와 확인 시각을 함께 입력해 주세요.',
  VERIFICATION_REQUIRED: '영업 상태를 바꾸거나 휴업·폐업으로 둘 때는 확인 출처와 확인 시각이 필요합니다.',
  FUTURE_DATETIME: '확인 시각은 현재 이후일 수 없습니다.',
};

const VERIFICATION_CLEAR_MESSAGE =
  '기록된 확인 정보는 지울 수 없습니다. 새로 확인했다면 출처와 시각을 고쳐 입력해 주세요.';

const OPENING_MESSAGES: Record<string, string> = {
  OPENING_PAIR_REQUIRED: '개업일과 확인 출처를 함께 입력해 주세요.',
  FUTURE_DATE: '확인된 실제 개업일만 입력합니다. 미래 날짜는 입력할 수 없습니다.',
};

/** 수정 화면에서는 원래 값을 알아야 상태 변경 규칙을 판단할 수 있다. */
export function makePlaceSchema(original: AdminPlace | null, now: () => number = Date.now) {
  return z
    .object({
      name: z.string(),
      latitude: z.string(),
      longitude: z.string(),
      roadAddress: z.string(),
      lotAddress: z.string(),
      locationDetail: z.string(),
      description: z.string(),
      categoryCodes: z.array(z.string()),
      primaryCategoryCode: z.string().nullable(),
      labelCodes: z.array(z.string()),
      businessStatus: z.enum(['operating', 'temporarilyClosed', 'closed']),
      businessStatusSource: z.string(),
      businessStatusVerifiedAt: z.string(),
      openedOn: z.string(),
      openingSource: z.string(),
      photos: z.array(z.custom<FormPhoto>()),
    })
    .superRefine((values, ctx) => {
      const issue = (path: keyof PlaceFormValues, message: string) =>
        ctx.addIssue({ code: 'custom', path: [path], message });

      const textFields = [
        'name',
        'description',
        'roadAddress',
        'lotAddress',
        'locationDetail',
        'businessStatusSource',
        'openingSource',
      ] as const;
      for (const field of textFields) {
        if (hasUnstorableChar(values[field])) issue(field, UNSTORABLE_CHAR_MESSAGE);
      }
      if (values.photos.some((p) => p.kind === 'new' && hasUnstorableChar(p.source))) {
        issue('photos', `사진 출처에 ${UNSTORABLE_CHAR_MESSAGE}`);
      }

      if (normalizeText(values.name) === '') issue('name', '장소 이름을 입력해 주세요.');
      else if (textLength(values.name) > PLACE_NAME_MAX_LENGTH) {
        issue('name', `장소 이름은 ${PLACE_NAME_MAX_LENGTH}자 이하로 입력해 주세요.`);
      }

      const latitude = parseCoordinate(values.latitude);
      const longitude = parseCoordinate(values.longitude);
      if (latitude === null) issue('latitude', '위도를 입력해 주세요.');
      else if (!isValidLatitude(latitude)) issue('latitude', '위도는 -90 ~ 90 사이의 숫자입니다.');
      if (longitude === null) issue('longitude', '경도를 입력해 주세요.');
      else if (!isValidLongitude(longitude)) issue('longitude', '경도는 -180 ~ 180 사이의 숫자입니다.');

      if (textLength(values.locationDetail) > LOCATION_DETAIL_MAX_LENGTH) {
        issue('locationDetail', `상세 위치는 ${LOCATION_DETAIL_MAX_LENGTH}자 이하로 입력해 주세요.`);
      }
      if (textLength(values.description) > PLACE_DESCRIPTION_MAX_LENGTH) {
        issue('description', `소개는 ${PLACE_DESCRIPTION_MAX_LENGTH}자 이하로 줄여 주세요.`);
      }

      if (values.categoryCodes.length === 0) issue('categoryCodes', '카테고리를 하나 이상 골라 주세요.');
      else if (!values.primaryCategoryCode || !values.categoryCodes.includes(values.primaryCategoryCode)) {
        issue('primaryCategoryCode', '고른 카테고리 중 대표를 하나 정해 주세요.');
      }

      const verifiedAtInput = values.businessStatusVerifiedAt;
      const verifiedAt = fromKstInput(verifiedAtInput);
      // 기록된 확인 정보는 지울 수 없다(plasurf-docs #112). 상태를 바꿀 때는 아래 규칙대로 새 출처·시각이 필요하다.
      const sourceInput = normalizeOptionalText(values.businessStatusSource);
      const clearing =
        !!original &&
        values.businessStatus === original.place.businessStatus &&
        ((!!original.businessStatusSource && !sourceInput) || (!!original.businessStatusVerifiedAt && !verifiedAt));
      if (clearing) {
        if (original.businessStatusSource && !sourceInput) issue('businessStatusSource', VERIFICATION_CLEAR_MESSAGE);
        if (original.businessStatusVerifiedAt && !verifiedAt)
          issue('businessStatusVerifiedAt', VERIFICATION_CLEAR_MESSAGE);
      }
      const business = clearing
        ? null
        : businessVerificationProblem({
            status: values.businessStatus,
            previousStatus: original?.place.businessStatus ?? null,
            source: normalizeOptionalText(values.businessStatusSource),
            verifiedAt,
            verificationProvided: verificationChanged(values, original),
            now: now(),
          });
      if (business === 'FUTURE_DATETIME') issue('businessStatusVerifiedAt', BUSINESS_MESSAGES[business]!);
      else if (business === 'VERIFICATION_PAIR_REQUIRED') {
        issue(
          normalizeOptionalText(values.businessStatusSource) ? 'businessStatusVerifiedAt' : 'businessStatusSource',
          BUSINESS_MESSAGES[business]!,
        );
      } else if (business) issue('businessStatusSource', BUSINESS_MESSAGES[business]!);

      const opening = openingProblem(
        values.openedOn || null,
        normalizeOptionalText(values.openingSource),
        todayInKorea(now()),
      );
      if (opening === 'OPENING_PAIR_REQUIRED') {
        issue(values.openedOn ? 'openingSource' : 'openedOn', OPENING_MESSAGES[opening]!);
      } else if (opening) issue('openedOn', OPENING_MESSAGES[opening]!);

      if (values.photos.length > PLACE_PHOTO_MAX) issue('photos', `사진은 최대 ${PLACE_PHOTO_MAX}장입니다.`);
    });
}

/**
 * 제출할 PlaceWrite를 만든다. 등록은 전체를, 수정은 바뀐 필드만 보낸다.
 * 함께 다뤄야 하는 값(좌표, 카테고리+대표, 영업 상태+확인 정보, 개업일+출처)은 묶어서 보낸다.
 */
export function toPlaceWrite(values: PlaceFormValues, original: AdminPlace | null): PlaceWrite {
  const position = { latitude: Number(values.latitude.trim()), longitude: Number(values.longitude.trim()) };
  const business = {
    businessStatus: values.businessStatus,
    businessStatusSource: normalizeOptionalText(values.businessStatusSource),
    businessStatusVerifiedAt: fromKstInput(values.businessStatusVerifiedAt),
  };
  const opening = { openedOn: values.openedOn || null, openingSource: normalizeOptionalText(values.openingSource) };
  const text = {
    roadAddress: normalizeAddress(values.roadAddress),
    lotAddress: normalizeAddress(values.lotAddress),
    locationDetail: normalizeOptionalText(values.locationDetail),
    description: normalizeOptionalText(values.description),
  };

  if (!original) {
    return {
      name: normalizeText(values.name),
      position,
      categoryCodes: values.categoryCodes,
      primaryCategoryCode: values.primaryCategoryCode!,
      labelCodes: values.labelCodes,
      ...text,
      // 확인 정보 없이 영업 중이면 서버 기본값을 쓰도록 상태를 보내지 않는다.
      ...(business.businessStatus !== 'operating' || business.businessStatusSource ? business : {}),
      ...(opening.openedOn ? opening : {}),
      ...(values.photos.length > 0 && { photos: toPhotoWrites(values.photos) }),
    };
  }

  const { place } = original;
  const write: PlaceWrite = {};
  if (normalizeText(values.name) !== place.name) write.name = normalizeText(values.name);
  if (position.latitude !== place.position.latitude || position.longitude !== place.position.longitude) {
    write.position = position;
  }
  const originalCategories = place.categories.map((c) => c.code);
  if (!sameSet(values.categoryCodes, originalCategories) || values.primaryCategoryCode !== place.primaryCategory.code) {
    write.categoryCodes = values.categoryCodes;
    write.primaryCategoryCode = values.primaryCategoryCode!;
  }
  if (
    !sameSet(
      values.labelCodes,
      place.labels.map((l) => l.code),
    )
  )
    write.labelCodes = values.labelCodes;
  if (text.roadAddress !== place.roadAddress) write.roadAddress = text.roadAddress;
  if (text.lotAddress !== place.lotAddress) write.lotAddress = text.lotAddress;
  if (text.locationDetail !== place.locationDetail) write.locationDetail = text.locationDetail;
  if (text.description !== place.description) write.description = text.description;
  if (business.businessStatus !== place.businessStatus || verificationChanged(values, original))
    Object.assign(write, business);
  if (opening.openedOn !== original.openedOn || opening.openingSource !== original.openingSource)
    Object.assign(write, opening);
  // 새 사진이 있거나 순서·구성이 바뀌면 전체 목록을 다시 보낸다(첫 번째가 대표). 그대로면 생략해 유지한다.
  const unchanged =
    values.photos.every((p) => p.kind === 'existing') &&
    values.photos.map(formPhotoKey).join() === place.photos.map((p) => p.id).join();
  if (!unchanged) write.photos = toPhotoWrites(values.photos);
  return write;
}

/** 서버 fieldErrors의 필드를 폼 필드로 바꾼다. */
export const PLACE_FIELD_MAP: Record<string, keyof PlaceFormValues> = { position: 'latitude' };

/**
 * 서버 fieldErrors의 문구. 계약(design/api/admin.md#장소-등록수정-입력과-응답, plasurf-docs #104)의 field·code 조합으로 고른다.
 * 화면이 제출 전에 막지 못한 경우(다른 관리자가 분류를 중지함, 기기 시계 차이 등)에 보인다.
 */
export function placeErrorMessage(field: string, code: string): string {
  if (code === UNSTORABLE_CHAR_CODE)
    return field === 'photos' ? `사진 출처에 ${UNSTORABLE_CHAR_MESSAGE}` : UNSTORABLE_CHAR_MESSAGE;
  switch (`${field}:${code}`) {
    case 'name:TOO_LONG':
      return `장소 이름은 ${PLACE_NAME_MAX_LENGTH}자 이하로 입력해 주세요.`;
    case 'businessStatusSource:REQUIRED':
      return '확인 출처가 필요합니다. 휴업·폐업이거나 상태를 바꿀 때는 필수이고, 기록된 출처는 지울 수 없습니다.';
    case 'businessStatusVerifiedAt:REQUIRED':
      return '확인 시각이 필요합니다. 휴업·폐업이거나 상태를 바꿀 때는 필수이고, 기록된 시각은 지울 수 없습니다.';
    case 'openedOn:UNSUPPORTED_VALUE':
      return OPENING_MESSAGES.FUTURE_DATE!;
    case 'categoryCodes:DUPLICATE':
    case 'labelCodes:DUPLICATE':
      return '같은 분류가 두 번 들어 있습니다.';
    case 'businessStatusVerifiedAt:UNSUPPORTED_VALUE':
      return BUSINESS_MESSAGES.FUTURE_DATETIME!;
    case 'openedOn:REQUIRED':
    case 'openingSource:REQUIRED':
      return OPENING_MESSAGES.OPENING_PAIR_REQUIRED!;
    case 'categoryCodes:UNSUPPORTED_VALUE':
    case 'labelCodes:UNSUPPORTED_VALUE':
      return '없거나 사용 중지된 분류는 새로 붙일 수 없습니다. 분류 목록을 다시 확인해 주세요.';
    case 'primaryCategoryCode:UNSUPPORTED_VALUE':
      return '대표 카테고리는 고른 카테고리 중 사용 중인 것으로 정해 주세요.';
  }
  // 그 밖의 코드 (모두 계약에 있다. design/api/admin.md#장소-등록수정-입력과-응답)
  if (code === 'TOO_MANY') return `사진은 최대 ${PLACE_PHOTO_MAX}장입니다.`;
  if (code === 'DUPLICATE') return '같은 사진이 두 번 들어 있습니다.';
  if (code === 'UNKNOWN_PHOTO')
    return '이 장소에 연결되지 않은 사진이 있습니다. 화면을 새로 고친 뒤 다시 시도해 주세요.';
  if (code === 'TOO_LONG') {
    const max = field === 'description' ? PLACE_DESCRIPTION_MAX_LENGTH : LOCATION_DETAIL_MAX_LENGTH;
    return `${max}자 이하로 입력해 주세요.`;
  }
  if (code === 'OUT_OF_RANGE') return '좌표 범위를 확인해 주세요.';
  if (code === 'REQUIRED') return field === 'position' ? '좌표를 입력해 주세요.' : '입력해 주세요.';
  return '입력값을 확인해 주세요.';
}
