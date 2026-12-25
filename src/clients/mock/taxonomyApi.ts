import {
  hasUnstorableChar,
  INVALID_CHARACTER,
  normalizeOptionalText,
  normalizeText,
  textLength,
} from '../../domain/text';
import {
  CATEGORY_ICON_CODES,
  LABEL_TYPES,
  TAXONOMY_CODE_PATTERN,
  TAXONOMY_DESCRIPTION_MAX_LENGTH,
  TAXONOMY_NAME_MAX_LENGTH,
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
/** 요청 형식 오류(필수 값 누락·타입 불일치·경로 코드 형식). fieldErrors는 생략한다. */
const validationFailed = () => new ApiError(400, 'VALIDATION_FAILED', '요청 값을 확인해 주세요.');

/** 등록 본문의 code. 문자열이 아니면 형식 오류, 규칙 위반은 INVALID_FORMAT (design/api/admin.md#분류-코드-형식과-오류) */
function checkCode(code: unknown, errors: ApiFieldError[]) {
  if (typeof code !== 'string') throw validationFailed();
  if (!TAXONOMY_CODE_PATTERN.test(code)) errors.push({ field: 'code', code: 'INVALID_FORMAT' });
}

/** 수정 경로의 코드 형식이 맞지 않으면 404가 아니라 400 VALIDATION_FAILED다. */
function checkPathCode(code: string) {
  if (!TAXONOMY_CODE_PATTERN.test(code)) throw validationFailed();
}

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

/**
 * 분류 설명 (design/api/admin.md#분류-설명과-레이블-타입)
 * 문자열·null 이외는 VALIDATION_FAILED, 정규화 후 500자를 넘으면 description TOO_LONG.
 * 반환값: 저장할 값(null은 비움), 생략이면 undefined
 */
function checkDescription(value: unknown, errors: ApiFieldError[]): string | null | undefined {
  if (value === undefined) return undefined;
  if (value !== null && typeof value !== 'string') throw validationFailed();
  if (hasUnstorableChar(value)) {
    errors.push({ field: 'description', code: INVALID_CHARACTER });
    return undefined;
  }
  const normalized = normalizeOptionalText(value);
  if (normalized !== null && textLength(normalized) > TAXONOMY_DESCRIPTION_MAX_LENGTH) {
    errors.push({ field: 'description', code: 'TOO_LONG' });
  }
  return normalized;
}

/** 레이블 타입: 등록에서 생략하거나 문자열이 아니면 VALIDATION_FAILED, 허용 목록 밖이면 type UNSUPPORTED_VALUE */
function checkLabelType(value: unknown, errors: ApiFieldError[], creating: boolean) {
  if ((creating || value !== undefined) && typeof value !== 'string') throw validationFailed();
  if (value !== undefined && !(LABEL_TYPES as readonly unknown[]).includes(value)) {
    errors.push({ field: 'type', code: 'UNSUPPORTED_VALUE' });
  }
}

/**
 * 분류 이름과 활성 여부 (design/api/admin.md#분류-이름과-활성-여부)
 * 등록에서 name 누락·비문자열, 불리언이 아닌 active(null 포함)는 VALIDATION_FAILED.
 * 저장할 수 없는 문자는 INVALID_FORMAT, 정규화 후 빈 이름은 REQUIRED, 50자 초과는 TOO_LONG.
 */
function checkNameAndActive(input: { name?: unknown; active?: unknown }, errors: ApiFieldError[], creating: boolean) {
  if ((creating || input.name !== undefined) && typeof input.name !== 'string') throw validationFailed();
  if (input.active !== undefined && typeof input.active !== 'boolean') throw validationFailed();
  if (typeof input.name !== 'string') return;
  const name = normalizeText(input.name);
  if (hasUnstorableChar(input.name)) errors.push({ field: 'name', code: 'INVALID_FORMAT' });
  else if (name === '') errors.push({ field: 'name', code: 'REQUIRED' });
  else if (textLength(name) > TAXONOMY_NAME_MAX_LENGTH) errors.push({ field: 'name', code: 'TOO_LONG' });
}

/**
 * 카테고리 아이콘 코드 (design/api/admin.md#카테고리-아이콘-코드)
 * 등록에서 생략하거나 문자열이 아니면 VALIDATION_FAILED, 지원 목록 밖의 문자열은 iconCode UNSUPPORTED_VALUE.
 */
function checkCategory(input: CategoryUpdate, errors: ApiFieldError[], creating: boolean) {
  if ((creating || input.iconCode !== undefined) && typeof input.iconCode !== 'string') throw validationFailed();
  if (input.sortOrder !== undefined && !Number.isInteger(input.sortOrder)) throw validationFailed();
  checkNameAndActive(input, errors, creating);
  if (input.iconCode !== undefined && !(CATEGORY_ICON_CODES as readonly string[]).includes(input.iconCode)) {
    errors.push({ field: 'iconCode', code: 'UNSUPPORTED_VALUE' });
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
      checkCode(input.code, errors);
      checkCategory(input, errors, true);
      const description = checkDescription(input.description, errors);
      if (errors.length) throw invalid(errors);
      if (store.getState().categories.some((c) => c.code === input.code)) throw duplicate();
      const record: MockCategoryRecord = {
        code: input.code,
        name: normalizeText(input.name),
        description: description ?? null,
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
      checkPathCode(code);
      if (!store.getState().categories.some((c) => c.code === code)) throw notFound();
      const errors: ApiFieldError[] = [];
      checkCategory(input, errors, false);
      const description = checkDescription(input.description, errors);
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
        if (description !== undefined) target.description = description;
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
      // code 오름차순 (design/api/admin.md#레이블-목록-조회)
      const sorted = [...state.labels].sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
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
      checkCode(input.code, errors);
      checkLabelType(input.type, errors, true);
      checkNameAndActive(input, errors, true);
      const description = checkDescription(input.description, errors);
      if (errors.length) throw invalid(errors);
      if (store.getState().labels.some((l) => l.code === input.code)) throw duplicate();
      const record: MockLabelRecord = {
        code: input.code,
        name: normalizeText(input.name),
        description: description ?? null,
        type: input.type,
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
      checkPathCode(code);
      if (!store.getState().labels.some((l) => l.code === code)) throw notFound();
      const errors: ApiFieldError[] = [];
      checkLabelType(input.type, errors, false);
      checkNameAndActive(input, errors, false);
      const description = checkDescription(input.description, errors);
      if (errors.length) throw invalid(errors);
      store.update((draft) => {
        const target = draft.labels.find((l) => l.code === code)!;
        if (input.name !== undefined) target.name = normalizeText(input.name);
        if (description !== undefined) target.description = description;
        // 타입을 바꿔도 코드와 장소 연결은 그대로 둔다.
        if (input.type !== undefined) target.type = input.type;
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
