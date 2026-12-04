/** 장소 카테고리·레이블. design/api/admin.md#장소와-분류-관리 */

export interface AdminCategory {
  code: string;
  name: string;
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
  active: boolean;
  /** 이 레이블이 붙은 고유 장소 수. 폐업·휴업 포함 */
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

/** 코드는 등록 후 바꾸지 않는다(수정 경로에 쓰인다). 형식은 2~32자 (확정) */
export const TAXONOMY_CODE_PATTERN = /^[a-z][a-z0-9_]{1,31}$/;

/** 카테고리 아이콘 코드 초기 선택지. 회원 웹·관리자 웹이 같은 목록을 지원한다. */
export const CATEGORY_ICON_CODES = ['coffee', 'utensils', 'wine', 'book', 'palette', 'trees'] as const;
