import { describe, expect, it } from 'vitest';
import type { AdminPlace } from '../../domain/place';
import { makePlaceSchema, parseCoordinatePair, toFormValues, toPlaceWrite } from './placeForm';

const NOW = Date.parse('2026-12-04T03:00:00Z');

const original: AdminPlace = {
  place: {
    id: 'p1',
    name: '테이블 포 투',
    roadAddress: '서울 성동구 연무장5길 12',
    lotAddress: null,
    locationDetail: null,
    position: { latitude: 37.5454, longitude: 127.0553 },
    region: null,
    primaryCategory: { code: 'restaurant', name: '음식점', iconCode: 'utensils' },
    categories: [{ code: 'restaurant', name: '음식점', iconCode: 'utensils' }],
    labels: [],
    businessStatus: 'closed',
    photos: [
      { id: 'ph1', url: 'data:1', source: null },
      { id: 'ph2', url: 'data:2', source: '운영사 제공' },
    ],
  },
  version: '1',
  updatedAt: '2026-11-20T05:00:00.000Z',
  businessStatusSource: '현장 확인',
  businessStatusVerifiedAt: '2026-11-20T05:00:00.000Z',
  openedOn: null,
  openingSource: null,
};

const issues = (values: ReturnType<typeof toFormValues>, base: AdminPlace | null = original) => {
  const result = makePlaceSchema(base, () => NOW).safeParse(values);
  return result.success ? [] : result.error.issues.map((i) => `${String(i.path[0])}:${i.message}`);
};

describe('장소 폼 → 수정 요청', () => {
  it('아무것도 바꾸지 않으면 빈 요청', () => {
    expect(toPlaceWrite(toFormValues(original), original)).toEqual({});
  });

  it('바뀐 필드만, 함께 다루는 값은 묶어서 보낸다', () => {
    const values = {
      ...toFormValues(original),
      lotAddress: '  성수동2가 1  ',
      longitude: '127.06',
      labelCodes: ['quiet'],
    };
    expect(toPlaceWrite(values, original)).toEqual({
      lotAddress: '성수동2가 1',
      position: { latitude: 37.5454, longitude: 127.06 },
      labelCodes: ['quiet'],
    });
  });

  it('주소를 비우면 null로 지운다', () => {
    const values = { ...toFormValues(original), roadAddress: '   ' };
    expect(toPlaceWrite(values, original)).toEqual({ roadAddress: null });
  });

  it('대표만 바꿔도 카테고리 목록과 함께 보낸다', () => {
    const values = { ...toFormValues(original), categoryCodes: ['restaurant', 'bar'], primaryCategoryCode: 'bar' };
    expect(toPlaceWrite(values, original)).toMatchObject({
      categoryCodes: ['restaurant', 'bar'],
      primaryCategoryCode: 'bar',
    });
  });

  it('영업 중 기본값으로 등록하면 상태를 보내지 않는다', () => {
    const values = {
      ...toFormValues(null),
      name: '새 곳',
      latitude: '37.5',
      longitude: '127',
      categoryCodes: ['cafe'],
      primaryCategoryCode: 'cafe',
    };
    const write = toPlaceWrite(values, null);
    expect(write).not.toHaveProperty('businessStatus');
    expect(write).not.toHaveProperty('openedOn');
  });
});

describe('사진 목록', () => {
  it('그대로면 photos를 보내지 않는다(유지)', () => {
    expect(toPlaceWrite(toFormValues(original), original)).not.toHaveProperty('photos');
  });

  it('순서만 바꿔도 전체 목록을 보낸다(첫 번째가 대표)', () => {
    const values = toFormValues(original);
    expect(toPlaceWrite({ ...values, photos: [...values.photos].reverse() }, original)).toEqual({
      photos: [{ photoId: 'ph2' }, { photoId: 'ph1' }],
    });
  });

  it('새 사진은 uploadId와 선택 출처로 보낸다', () => {
    const values = toFormValues(original);
    const photos = [
      { kind: 'new' as const, uploadId: 'u1', url: 'data:u1', source: '  현장 촬영 ' },
      { kind: 'new' as const, uploadId: 'u2', url: 'data:u2', source: '' },
      ...values.photos,
    ];
    expect(toPlaceWrite({ ...values, photos }, original)).toEqual({
      photos: [{ uploadId: 'u1', source: '현장 촬영' }, { uploadId: 'u2' }, { photoId: 'ph1' }, { photoId: 'ph2' }],
    });
  });

  it('모두 빼면 빈 목록을 보낸다', () => {
    expect(toPlaceWrite({ ...toFormValues(original), photos: [] }, original)).toEqual({ photos: [] });
  });

  it('5장을 넘으면 막는다', () => {
    const photos = Array.from({ length: 6 }, (_, i) => ({
      kind: 'new' as const,
      uploadId: `u${i}`,
      url: '',
      source: '',
    }));
    expect(issues({ ...toFormValues(original), photos })[0]).toMatch(/^photos:/);
  });
});

describe('장소 폼 검증', () => {
  it('원래 값은 통과한다', () => {
    expect(issues(toFormValues(original))).toEqual([]);
  });

  it('상태를 바꾸면서 기존 확인 정보를 그대로 두면 막는다', () => {
    const values = { ...toFormValues(original), businessStatus: 'operating' as const };
    expect(issues(values)).toEqual([expect.stringMatching(/^businessStatusSource:/)]);
  });

  it('상태를 바꾸면서 새 확인 정보를 넣으면 통과한다', () => {
    const values = {
      ...toFormValues(original),
      businessStatus: 'operating' as const,
      businessStatusSource: '재영업 확인',
      businessStatusVerifiedAt: '2026-12-04T11:00',
    };
    expect(issues(values)).toEqual([]);
  });

  it('미래의 확인 시각과 개업일은 막는다', () => {
    const values = {
      ...toFormValues(original),
      businessStatusVerifiedAt: '2026-12-05T09:00',
      businessStatusSource: '현장 확인',
    };
    expect(issues(values)[0]).toMatch(/^businessStatusVerifiedAt:/);
    const opening = { ...toFormValues(original), openedOn: '2026-12-05', openingSource: '공지' };
    expect(issues(opening)[0]).toMatch(/^openedOn:/);
  });

  it('필수 값과 좌표 범위', () => {
    const result = issues(toFormValues(null), null).map((i) => i.split(':')[0]);
    expect(result).toEqual(['name', 'latitude', 'longitude', 'categoryCodes']);
    const range = issues({ ...toFormValues(original), latitude: '91' });
    expect(range[0]).toMatch(/^latitude:/);
  });
});

describe('좌표 붙여넣기', () => {
  it.each([
    ['37.5446, 127.0473', { latitude: '37.5446', longitude: '127.0473' }],
    ['37.5446 127.0473', { latitude: '37.5446', longitude: '127.0473' }],
    ['서울', null],
  ])('%s', (text, expected) => {
    expect(parseCoordinatePair(text)).toEqual(expected);
  });
});
