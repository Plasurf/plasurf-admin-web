/** 장소 카테고리·레이블. design/api/admin.md#장소와-분류-관리 */

export interface AdminCategory {
  code: string;
  name: string;
  /** 회원 화면의 대표 카테고리 아이콘. API 초안의 AdminCategory에는 아직 없다(제안). */
  iconCode: string;
  sortOrder: number;
  active: boolean;
  /** 이 카테고리가 붙은 장소 수 (제안 필드) */
  placeCount: number;
  /** 그중 대표 카테고리로 쓰는 장소 수 (제안 필드) */
  primaryPlaceCount: number;
}

export interface AdminLabel {
  code: string;
  name: string;
  active: boolean;
  /** 이 레이블이 붙은 장소 수 (제안 필드) */
  placeCount: number;
}

export interface CategoryCreate {
  code: string;
  name: string;
  iconCode: string;
  sortOrder?: number;
  active?: boolean;
}
export type CategoryUpdate = Partial<Pick<AdminCategory, 'name' | 'iconCode' | 'sortOrder' | 'active'>>;

export interface LabelCreate {
  code: string;
  name: string;
  active?: boolean;
}
export type LabelUpdate = Partial<Pick<AdminLabel, 'name' | 'active'>>;

/** 코드는 등록 후 바꾸지 않는다(수정 경로에 쓰인다). 프로토타입 제안 형식 */
export const TAXONOMY_CODE_PATTERN = /^[a-z][a-z0-9_]{1,31}$/;

/** 회원 웹(plasurf-web)의 TypeIcon이 지원하는 카테고리 아이콘 코드 */
export const CATEGORY_ICON_CODES = ['coffee', 'utensils', 'wine', 'book', 'palette', 'trees'] as const;
