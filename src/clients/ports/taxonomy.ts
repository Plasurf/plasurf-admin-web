import type {
  AdminCategory,
  AdminLabel,
  CategoryCreate,
  CategoryUpdate,
  LabelCreate,
  LabelUpdate,
} from '../../domain/taxonomy';
import type { Page, PageParams } from './common';

/** 카테고리·레이블. 삭제는 없고 사용 여부만 바꾼다. */
export interface TaxonomyClient {
  listCategories(params?: PageParams): Promise<Page<AdminCategory>>;
  createCategory(input: CategoryCreate): Promise<AdminCategory>;
  updateCategory(code: string, input: CategoryUpdate): Promise<AdminCategory>;
  listLabels(params?: PageParams): Promise<Page<AdminLabel>>;
  createLabel(input: LabelCreate): Promise<AdminLabel>;
  updateLabel(code: string, input: LabelUpdate): Promise<AdminLabel>;
}
