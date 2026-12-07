import { describe, expect, it } from 'vitest';
import type { AdminPlace } from '../../domain/place';
import { analyzeConflict, mergeValues } from './placeConflict';
import { toFormValues, type PlaceFormValues } from './placeForm';

const original: AdminPlace = {
  place: {
    id: 'p1',
    name: '파운드 서울',
    roadAddress: '서울 성동구 연무장길 32',
    lotAddress: null,
    locationDetail: null,
    description: null,
    position: { latitude: 37.5432, longitude: 127.0527 },
    region: null,
    primaryCategory: { code: 'cafe', name: '카페', iconCode: 'coffee' },
    categories: [{ code: 'cafe', name: '카페', iconCode: 'coffee' }],
    labels: [],
    businessStatus: 'operating',
    photos: [],
  },
  version: '1',
  updatedAt: '2026-11-01T00:00:00.000Z',
  businessStatusSource: null,
  businessStatusVerifiedAt: null,
  openedOn: null,
  openingSource: null,
};

const base = toFormValues(original);
const edit = (patch: Partial<PlaceFormValues>) => ({ ...base, ...patch });

describe('장소 충돌 분석', () => {
  it('다른 관리자만 바꾼 항목은 최신 값, 나만 바꾼 항목은 내 값, 둘 다 바꾼 항목은 충돌', () => {
    const mine = edit({ name: '파운드 서울 성수점', lotAddress: '성수동2가 1' });
    const theirs = edit({ name: '파운드 서울 (본점)', labelCodes: ['parking'] });
    const analysis = analyzeConflict(base, mine, theirs);
    expect(analysis).toEqual({ takenFromLatest: ['labels'], keptMine: ['lotAddress'], conflicts: ['name'] });
  });

  it('둘 다 같은 값으로 바꿨으면 충돌이 아니다(공백·순서 무시)', () => {
    const mine = edit({ name: ' 파운드 서울 ', labelCodes: ['parking', 'vegan'] });
    const theirs = edit({ labelCodes: ['vegan', 'parking'] });
    expect(analyzeConflict(base, mine, theirs).conflicts).toEqual([]);
  });

  it('카테고리와 대표는 한 묶음으로 본다', () => {
    const mine = edit({ categoryCodes: ['cafe', 'bar'], primaryCategoryCode: 'bar' });
    const theirs = edit({ categoryCodes: ['cafe', 'bar'] });
    expect(analyzeConflict(base, mine, theirs).conflicts).toEqual(['categories']);
  });
});

describe('장소 충돌 병합', () => {
  it('최신 값 위에 내 변경과 고른 값을 얹는다', () => {
    const mine = edit({ name: '파운드 서울 성수점', lotAddress: '성수동2가 1', locationDetail: '2층' });
    const theirs = edit({ name: '파운드 서울 (본점)', locationDetail: '1층 안쪽', labelCodes: ['parking'] });
    const analysis = analyzeConflict(base, mine, theirs);
    const merged = mergeValues(mine, theirs, analysis, { name: 'mine', locationDetail: 'theirs' });
    expect(merged).toMatchObject({
      name: '파운드 서울 성수점',
      locationDetail: '1층 안쪽',
      lotAddress: '성수동2가 1',
      labelCodes: ['parking'],
    });
  });
});
