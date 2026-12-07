import { normalizeOptionalText, normalizeText } from '../../domain/text';
import { formPhotoKey, type PlaceFormValues } from './placeForm';

/**
 * 장소 동시 수정 충돌(409 PLACE_VERSION_CONFLICT) 해결.
 * 편집을 시작한 값(base), 내가 고친 값(mine), 다시 읽은 최신 값(theirs)을 함께 저장되는 묶음 단위로 비교한다.
 * - 다른 관리자만 바꾼 묶음: 최신 값을 반영한다.
 * - 나만 바꾼 묶음: 내 값을 유지한다.
 * - 둘 다 바꿨고 값이 다르면 충돌: 묶음마다 내 값/최신 값 중 고른다.
 */

export type ConflictGroupKey =
  | 'name'
  | 'position'
  | 'roadAddress'
  | 'lotAddress'
  | 'locationDetail'
  | 'description'
  | 'categories'
  | 'labels'
  | 'business'
  | 'opening'
  | 'photos';

type FieldKey = keyof PlaceFormValues;

/** 함께 저장되는 값들을 한 묶음으로 본다(toPlaceWrite와 같은 단위). */
export const CONFLICT_GROUPS: { key: ConflictGroupKey; label: string; fields: FieldKey[] }[] = [
  { key: 'name', label: '장소 이름', fields: ['name'] },
  { key: 'position', label: '좌표', fields: ['latitude', 'longitude'] },
  { key: 'roadAddress', label: '도로명주소', fields: ['roadAddress'] },
  { key: 'lotAddress', label: '지번주소', fields: ['lotAddress'] },
  { key: 'locationDetail', label: '상세 위치', fields: ['locationDetail'] },
  { key: 'description', label: '장소 소개', fields: ['description'] },
  { key: 'categories', label: '카테고리', fields: ['categoryCodes', 'primaryCategoryCode'] },
  { key: 'labels', label: '레이블', fields: ['labelCodes'] },
  {
    key: 'business',
    label: '영업 상태',
    fields: ['businessStatus', 'businessStatusSource', 'businessStatusVerifiedAt'],
  },
  { key: 'opening', label: '개업일', fields: ['openedOn', 'openingSource'] },
  { key: 'photos', label: '사진', fields: ['photos'] },
];

/** 저장했을 때 같은 결과가 되는지로 비교한다(공백·NFC 정규화, 집합 순서 무시). */
function groupValue(values: PlaceFormValues, key: ConflictGroupKey): string {
  const text = (v: string) => normalizeOptionalText(v) ?? '';
  switch (key) {
    case 'name':
      return normalizeText(values.name);
    case 'position':
      return `${Number(values.latitude.trim())},${Number(values.longitude.trim())}`;
    case 'roadAddress':
    case 'lotAddress':
    case 'locationDetail':
    case 'description':
      return text(values[key]);
    case 'categories':
      return `${[...values.categoryCodes].sort().join(',')}|${values.primaryCategoryCode ?? ''}`;
    case 'labels':
      return [...values.labelCodes].sort().join(',');
    case 'business':
      return [values.businessStatus, text(values.businessStatusSource), values.businessStatusVerifiedAt].join('|');
    case 'opening':
      return `${values.openedOn}|${text(values.openingSource)}`;
    case 'photos':
      // 순서가 의미 있다(첫 번째가 대표).
      return values.photos.map(formPhotoKey).join(',');
  }
}

export interface ConflictAnalysis {
  /** 다른 관리자만 바꿔 최신 값을 반영한 묶음 */
  takenFromLatest: ConflictGroupKey[];
  /** 나만 바꿔 내 값을 유지한 묶음 */
  keptMine: ConflictGroupKey[];
  /** 둘 다 바꿨고 값이 달라 선택이 필요한 묶음 */
  conflicts: ConflictGroupKey[];
}

export function analyzeConflict(
  base: PlaceFormValues,
  mine: PlaceFormValues,
  theirs: PlaceFormValues,
): ConflictAnalysis {
  const result: ConflictAnalysis = { takenFromLatest: [], keptMine: [], conflicts: [] };
  for (const { key } of CONFLICT_GROUPS) {
    const b = groupValue(base, key);
    const m = groupValue(mine, key);
    const t = groupValue(theirs, key);
    const mineChanged = m !== b;
    const theirsChanged = t !== b;
    if (mineChanged && theirsChanged && m !== t) result.conflicts.push(key);
    else if (theirsChanged && !mineChanged) result.takenFromLatest.push(key);
    else if (mineChanged && !theirsChanged) result.keptMine.push(key);
  }
  return result;
}

export type ConflictChoice = 'mine' | 'theirs';

/**
 * 최신 값을 바탕으로 내 변경을 다시 얹는다. 나만 바꾼 묶음과, 충돌 중 "내 값"을 고른 묶음은 내 값을 쓴다.
 * 결과를 새 편집 값으로 두고, 최신 버전을 기준으로 다시 저장한다.
 */
export function mergeValues(
  mine: PlaceFormValues,
  theirs: PlaceFormValues,
  analysis: ConflictAnalysis,
  choices: Partial<Record<ConflictGroupKey, ConflictChoice>>,
): PlaceFormValues {
  const merged: PlaceFormValues = { ...theirs };
  const useMine = (key: ConflictGroupKey) =>
    analysis.keptMine.includes(key) || (analysis.conflicts.includes(key) && choices[key] === 'mine');
  for (const group of CONFLICT_GROUPS) {
    if (!useMine(group.key)) continue;
    for (const field of group.fields) {
      (merged as unknown as Record<string, unknown>)[field] = mine[field];
    }
  }
  return merged;
}

/** 충돌 화면에서 값을 짧게 보여준다. */
export function describeGroup(
  values: PlaceFormValues,
  key: ConflictGroupKey,
  names: { category: (code: string) => string; label: (code: string) => string },
): string {
  const or = (v: string) => (v.trim() ? v.trim() : '(없음)');
  switch (key) {
    case 'name':
      return or(values.name);
    case 'position':
      return `${values.latitude}, ${values.longitude}`;
    case 'roadAddress':
    case 'lotAddress':
    case 'locationDetail':
    case 'description':
      return or(values[key]);
    case 'categories':
      return values.categoryCodes.length
        ? values.categoryCodes
            .map((c) => `${names.category(c)}${c === values.primaryCategoryCode ? '(대표)' : ''}`)
            .join(', ')
        : '(없음)';
    case 'labels':
      return values.labelCodes.length ? values.labelCodes.map(names.label).join(', ') : '(없음)';
    case 'business':
      return [
        values.businessStatus,
        values.businessStatusSource.trim(),
        values.businessStatusVerifiedAt.replace('T', ' '),
      ]
        .filter(Boolean)
        .join(' · ');
    case 'opening':
      return values.openedOn ? `${values.openedOn} · ${or(values.openingSource)}` : '(없음)';
    case 'photos': {
      const added = values.photos.filter((p) => p.kind === 'new').length;
      return `${values.photos.length}장${added ? ` (새 사진 ${added}장)` : ''}`;
    }
  }
}
