/** 장소 카테고리·레이블. design/api/admin.md#장소와-분류-관리 */

export interface AdminCategory {
  code: string;
  name: string;
  /** 어떤 장소에 적용할지 적는 관리자용 설명. 없으면 null (design/api/admin.md#분류-설명과-레이블-타입) */
  description: string | null;
  /** 회원 화면의 대표 카테고리 아이콘. 허용 목록은 CATEGORY_ICON_CODES (design/api/admin.md#카테고리-아이콘-코드) */
  iconCode: string;
  sortOrder: number;
  active: boolean;
  /** 이 카테고리가 붙은 고유 장소 수. 폐업·휴업 포함 (design/api/admin.md#분류-사용-장소-수) */
  placeCount: number;
  /** 그중 이 카테고리를 대표로 쓰는 장소 수 */
  primaryPlaceCount: number;
}

export interface AdminLabel {
  code: string;
  name: string;
  /** 어떤 근거로 부여할지 적는 관리자용 설명. 없으면 null */
  description: string | null;
  type: LabelType;
  active: boolean;
  /** 이 레이블이 붙은 고유 장소 수. 폐업·휴업 포함 */
  placeCount: number;
}

/**
 * 설명은 선택 입력이다. null이나 정규화 후 빈 값은 설명을 비운다.
 * 등록에서 생략하면 비워 두고, 수정에서 생략하면 기존 값을 유지한다.
 */
export interface CategoryCreate {
  code: string;
  name: string;
  iconCode: string;
  description?: string | null;
  sortOrder?: number;
  active?: boolean;
}
export type CategoryUpdate = Partial<Pick<AdminCategory, 'name' | 'description' | 'iconCode' | 'sortOrder' | 'active'>>;

/** 레이블 타입은 등록 시 필수이고, 수정에서 생략하면 유지한다. 바꿔도 코드와 장소 연결은 그대로다. */
export interface LabelCreate {
  code: string;
  name: string;
  type: LabelType;
  description?: string | null;
  active?: boolean;
}
export type LabelUpdate = Partial<Pick<AdminLabel, 'name' | 'description' | 'type' | 'active'>>;

/** 레이블 타입 (확정) */
export const LABEL_TYPES = ['cuisine', 'menu', 'atmosphere', 'amenity', 'visit_condition'] as const;
export type LabelType = (typeof LABEL_TYPES)[number];
export const LABEL_TYPE_LABELS: Record<LabelType, string> = {
  cuisine: '음식 계열',
  menu: '대표 메뉴',
  atmosphere: '분위기',
  amenity: '시설',
  visit_condition: '이용 조건',
};

/** 분류 설명 최대 길이. 앞뒤 공백 제거·NFC 정규화 후 코드 포인트로 센다 (확정) */
export const TAXONOMY_DESCRIPTION_MAX_LENGTH = 500;

/** 코드는 등록 후 바꾸지 않는다(수정 경로에 쓰인다). 형식은 2~32자 (확정) */
export const TAXONOMY_CODE_PATTERN = /^[a-z][a-z0-9_]{1,31}$/;

/** 분류 이름 최대 길이. 앞뒤 공백 제거·NFC 정규화 후 코드 포인트로 센다 (확정) */
export const TAXONOMY_NAME_MAX_LENGTH = 50;

/** 카테고리 아이콘 코드 선택지 13종. 회원 웹·관리자 웹이 같은 목록을 지원한다 (확정) */
export const CATEGORY_ICON_CODES = [
  'coffee',
  'utensils',
  'wine',
  'book',
  'palette',
  'trees',
  'shopping-bag',
  'scissors',
  'dumbbell',
  'plane',
  'stethoscope',
  'graduation-cap',
  'map-pin',
] as const;
export type CategoryIconCode = (typeof CATEGORY_ICON_CODES)[number];
