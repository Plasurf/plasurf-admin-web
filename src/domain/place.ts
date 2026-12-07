/** 공용 장소. design/api/admin.md#장소와-분류-관리, design/data-model.md#places */

export type BusinessStatus = 'operating' | 'temporarilyClosed' | 'closed';
export const BUSINESS_STATUSES: readonly BusinessStatus[] = ['operating', 'temporarilyClosed', 'closed'];
export const BUSINESS_STATUS_LABELS: Record<BusinessStatus, string> = {
  operating: '영업 중',
  temporarilyClosed: '휴업',
  closed: '폐업',
};

export interface GeoPosition {
  latitude: number;
  longitude: number;
}

/** 장소에 연결된 공용 사진. 회원 사진과 분리해 관리한다. */
export interface PlacePhoto {
  id: string;
  url: string;
  source: string | null;
}

/** 장소 저장 시 사진 목록 항목: 기존 사진은 photoId, 새 사진은 처리 완료(ready)된 uploadId */
export type PlacePhotoWrite = { photoId: string } | { uploadId: string; source?: string | null };

export type PhotoUploadStatus = 'pending' | 'ready' | 'failed' | 'attached' | 'deleting';

/** GET /place-photo-uploads/{uploadId} */
export interface PlacePhotoUpload {
  uploadId: string;
  status: PhotoUploadStatus;
  errorCode: string | null;
  /** ready일 때만 표시용 사진의 임시 서명 URL */
  previewUrl: string | null;
}

/** 장소당 공용 사진 상한. 첫 번째 사진이 대표 사진이다. */
export const PLACE_PHOTO_MAX = 5;

export interface CategoryRef {
  code: string;
  name: string;
  iconCode: string;
}

export interface LabelRef {
  code: string;
  name: string;
}

/** 확인되지 않은 단계는 null. 하나도 확인되지 않으면 region 전체가 null */
export interface PlaceRegion {
  sido: string | null;
  sigungu: string | null;
  eupmyeondong: string | null;
}

/**
 * GET /places 항목 (design/api/admin.md). 목록 주소는 도로명주소 → 지번주소 → 확인된 지역명 순으로 표시한다.
 */
export interface AdminPlaceSummary {
  id: string;
  name: string;
  roadAddress: string | null;
  lotAddress: string | null;
  /** 확인된 행정구역. 확인된 이름이 하나도 없으면 null */
  region: PlaceRegion | null;
  position: GeoPosition;
  primaryCategory: CategoryRef;
  businessStatus: BusinessStatus;
  businessStatusVerifiedAt: string | null;
  /** 첫 번째 공용 사진(대표) 또는 null */
  photo: PlacePhoto | null;
}

/** 공용 장소 상세의 공용 필드 */
export interface PlaceInfo {
  id: string;
  name: string;
  roadAddress: string | null;
  lotAddress: string | null;
  locationDetail: string | null;
  /** 관리자가 작성한 장소 상세 소개(일반 텍스트, 최대 500자). 없으면 null */
  description: string | null;
  position: GeoPosition;
  region: PlaceRegion | null;
  primaryCategory: CategoryRef;
  categories: CategoryRef[];
  labels: LabelRef[];
  businessStatus: BusinessStatus;
  /** 순서대로 최대 5장. 첫 번째가 대표 */
  photos: PlacePhoto[];
}

export interface AdminPlace {
  place: PlaceInfo;
  /** 편집 버전(문자열). 수정할 때 expectedVersion으로 그대로 보낸다. */
  version: string;
  updatedAt: string;
  businessStatusSource: string | null;
  businessStatusVerifiedAt: string | null;
  openedOn: string | null;
  openingSource: string | null;
}

/** 등록·수정 입력. 수정에서는 생략한 필드를 유지하고 null은 값을 지운다. 배열은 전체 교체 */
export interface PlaceWrite {
  name?: string;
  position?: GeoPosition;
  categoryCodes?: string[];
  primaryCategoryCode?: string;
  roadAddress?: string | null;
  lotAddress?: string | null;
  locationDetail?: string | null;
  /** 생략하면 유지(등록은 비움), null이나 빈 문자열은 소개를 비운다 */
  description?: string | null;
  labelCodes?: string[];
  businessStatus?: BusinessStatus;
  businessStatusSource?: string | null;
  businessStatusVerifiedAt?: string | null;
  openedOn?: string | null;
  openingSource?: string | null;
  /** 최대 5장, 배열 순서가 표시 순서이고 첫 번째가 대표. 생략하면 유지, 보내면 전체 교체, []는 모두 제거 */
  photos?: PlacePhotoWrite[];
}

export interface PlaceSearchParams {
  q?: string;
  businessStatus?: BusinessStatus;
  /** 대표 카테고리로 거른다. 카테고리 비활성화 전에 대체 대표를 지정할 장소를 찾을 때 쓴다. */
  primaryCategoryCode?: string;
}

/** 목록·상세에서 보여줄 주소: 도로명 → 지번 → 행정구역 */
export function displayAddress(place: {
  roadAddress: string | null;
  lotAddress?: string | null;
  region: PlaceRegion | null;
}): { text: string; kind: 'road' | 'lot' | 'region' | 'none' } {
  if (place.roadAddress) return { text: place.roadAddress, kind: 'road' };
  if (place.lotAddress) return { text: place.lotAddress, kind: 'lot' };
  const region = formatRegion(place.region);
  return region ? { text: region, kind: 'region' } : { text: '주소·지역 미확인', kind: 'none' };
}

export function formatRegion(region: PlaceRegion | null): string | null {
  if (!region) return null;
  const parts = [region.sido, region.sigungu, region.eupmyeondong].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : null;
}
