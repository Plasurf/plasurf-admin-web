import { hasUnstorableChar, INVALID_CHARACTER, normalizeText } from '../../domain/text';
import {
  CATEGORY_ICON_CODES,
  TAXONOMY_CODE_PATTERN,
  type AdminCategory,
  type AdminLabel,
  type CategoryCreate,
  type CategoryUpdate,
  type LabelCreate,
  type LabelUpdate,
} from '../../domain/taxonomy';
import { ApiError, type ApiFieldError } from '../errors';
import type { PageParams } from '../ports/common';
import { requirePermission } from './authApi';
import { paginate } from './paginate';
import type { MockCategoryRecord, MockLabelRecord, MockState, MockStore } from './store';

const invalid = (fieldErrors: ApiFieldError[]) =>
  new ApiError(400, 'TAXONOMY_INVALID', '입력값을 확인해 주세요.', { fieldErrors });
const duplicate = () =>
  new ApiError(409, 'CODE_DUPLICATE', '이미 사용 중인 코드입니다.', {
    fieldErrors: [{ field: 'code', code: 'DUPLICATE' }],
  });
const notFound = () => new ApiError(404, 'NOT_FOUND', '대상을 찾을 수 없습니다.');

function toCategory(record: MockCategoryRecord, state: MockState): AdminCategory {
  const using = state.places.filter((p) => p.categoryCodes.includes(record.code));
  return {
    ...record,
    placeCount: using.length,
    primaryPlaceCount: using.filter((p) => p.primaryCategoryCode === record.code).length,
  };
}

function toLabel(record: MockLabelRecord, state: MockState): AdminLabel {
  return { ...record, placeCount: state.places.filter((p) => p.labelCodes.includes(record.code)).length };
}

function checkCommon(input: { name?: string }, errors: ApiFieldError[]) {
  if (hasUnstorableChar(input.name)) errors.push({ field: 'name', code: INVALID_CHARACTER });
  else if (input.name !== undefined && normalizeText(input.name) === '')
    errors.push({ field: 'name', code: 'REQUIRED' });
}

function checkCategory(input: CategoryUpdate, errors: ApiFieldError[]) {
  checkCommon(input, errors);
  if (input.iconCode !== undefined && !(CATEGORY_ICON_CODES as readonly string[]).includes(input.iconCode)) {
    errors.push({ field: 'iconCode', code: 'INVALID' });
  }
  if (input.sortOrder !== undefined && !Number.isInteger(input.sortOrder)) {
    errors.push({ field: 'sortOrder', code: 'INVALID' });
  }
}

export function createTaxonomyApi(store: MockStore) {
  return {
    async listCategories(params?: PageParams) {
      await store.respond();
      requirePermission(store, 'taxonomy:manage');
      const state = store.getState();
      const sorted = [...state.categories].sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
      return paginate(
        sorted.map((c) => toCategory(c, state)),
        params,
        50,
      );
    },

    async createCategory(input: CategoryCreate): Promise<AdminCategory> {
      await store.respond();
      requirePermission(store, 'taxonomy:manage');
      const errors: ApiFieldError[] = [];
      if (!TAXONOMY_CODE_PATTERN.test(input.code)) errors.push({ field: 'code', code: 'FORMAT' });
      checkCategory({ ...input, name: input.name }, errors);
      if (errors.length) throw invalid(errors);
      if (store.getState().categories.some((c) => c.code === input.code)) throw duplicate();
      const record: MockCategoryRecord = {
        code: input.code,
        name: normalizeText(input.name),
        iconCode: input.iconCode,
        sortOrder: input.sortOrder ?? 0,
        active: input.active ?? true,
      };
      store.update((draft) => {
        draft.categories.push(record);
      });
      return toCategory(record, store.getState());
    },

    async updateCategory(code: string, input: CategoryUpdate): Promise<AdminCategory> {
      await store.respond();
      requirePermission(store, 'taxonomy:manage');
      if (!store.getState().categories.some((c) => c.code === code)) throw notFound();
      const errors: ApiFieldError[] = [];
      checkCategory(input, errors);
      if (errors.length) throw invalid(errors);
      // 대표로 쓰는 장소가 있으면 비활성화할 수 없다. 일반 카테고리로만 붙은 장소는 그대로 둔다.
      const state = store.getState();
      if (input.active === false && state.categories.find((c) => c.code === code)!.active) {
        const affectedPlaceCount = state.places.filter((p) => p.primaryCategoryCode === code).length;
        if (affectedPlaceCount > 0) {
          throw new ApiError(409, 'CATEGORY_STILL_PRIMARY', '대표 카테고리로 쓰는 장소가 있습니다.', {
            details: { affectedPlaceCount },
          });
        }
      }
      store.update((draft) => {
        const target = draft.categories.find((c) => c.code === code)!;
        if (input.name !== undefined) target.name = normalizeText(input.name);
        if (input.iconCode !== undefined) target.iconCode = input.iconCode;
        if (input.sortOrder !== undefined) target.sortOrder = input.sortOrder;
        if (input.active !== undefined) target.active = input.active;
      });
      const saved = store.getState();
      return toCategory(
        saved.categories.find((c) => c.code === code)!,
        saved,
      );
    },

    async listLabels(params?: PageParams) {
      await store.respond();
      requirePermission(store, 'taxonomy:manage');
      const state = store.getState();
      const sorted = [...state.labels].sort(
        (a, b) => a.name.localeCompare(b.name, 'ko') || a.code.localeCompare(b.code),
      );
      return paginate(
        sorted.map((l) => toLabel(l, state)),
        params,
        50,
      );
    },

    async createLabel(input: LabelCreate): Promise<AdminLabel> {
      await store.respond();
      requirePermission(store, 'taxonomy:manage');
      const errors: ApiFieldError[] = [];
      if (!TAXONOMY_CODE_PATTERN.test(input.code)) errors.push({ field: 'code', code: 'FORMAT' });
      checkCommon(input, errors);
      if (errors.length) throw invalid(errors);
      if (store.getState().labels.some((l) => l.code === input.code)) throw duplicate();
      const record: MockLabelRecord = {
        code: input.code,
        name: normalizeText(input.name),
        active: input.active ?? true,
      };
      store.update((draft) => {
        draft.labels.push(record);
      });
      return toLabel(record, store.getState());
    },

    async updateLabel(code: string, input: LabelUpdate): Promise<AdminLabel> {
      await store.respond();
      requirePermission(store, 'taxonomy:manage');
      if (!store.getState().labels.some((l) => l.code === code)) throw notFound();
      const errors: ApiFieldError[] = [];
      checkCommon(input, errors);
      if (errors.length) throw invalid(errors);
      store.update((draft) => {
        const target = draft.labels.find((l) => l.code === code)!;
        if (input.name !== undefined) target.name = normalizeText(input.name);
        if (input.active !== undefined) target.active = input.active;
      });
      const state = store.getState();
      return toLabel(
        state.labels.find((l) => l.code === code)!,
        state,
      );
    },
  };
}
