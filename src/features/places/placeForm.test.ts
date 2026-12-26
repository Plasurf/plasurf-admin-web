import { describe, expect, it } from 'vitest';
import type { AdminPlace } from '../../domain/place';
import { makePlaceSchema, parseCoordinatePair, placeErrorMessage, toFormValues, toPlaceWrite } from './placeForm';

const NOW = Date.parse('2026-12-04T03:00:00Z');

const original: AdminPlace = {
  place: {
    id: 'p1',
    name: '테이블 포 투',
    roadAddress: '서울 성동구 연무장5길 12',
    lotAddress: null,
    locationDetail: null,
    description: null,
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

  it('장소 이름은 정규화 후 100자까지 (plasurf-docs #112)', () => {
    expect(issues({ ...toFormValues(original), name: ` ${'😀'.repeat(100)} ` })).toEqual([]);
    expect(issues({ ...toFormValues(original), name: '😀'.repeat(101) })).toEqual([
      'name:장소 이름은 100자 이하로 입력해 주세요.',
    ]);
  });

  it('상태를 그대로 두고 기록된 확인 출처·시각을 지우면 막는다 (plasurf-docs #112)', () => {
    const cleared = { ...toFormValues(original), businessStatusSource: '', businessStatusVerifiedAt: '' };
    expect(issues(cleared)).toEqual([
      expect.stringMatching(/^businessStatusSource:기록된 확인 정보는 지울 수 없습니다/),
      expect.stringMatching(/^businessStatusVerifiedAt:기록된 확인 정보는 지울 수 없습니다/),
    ]);
    const sourceOnly = { ...toFormValues(original), businessStatusSource: '  ' };
    expect(issues(sourceOnly)).toEqual([expect.stringMatching(/^businessStatusSource:기록된/)]);
    // 기록이 없던 영업 중 장소는 비워 둔 채 저장할 수 있다.
    const operating = { ...original, place: { ...original.place, businessStatus: 'operating' as const } };
    const empty = { ...operating, businessStatusSource: null, businessStatusVerifiedAt: null };
    expect(issues(toFormValues(empty), empty)).toEqual([]);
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

describe('장소 소개', () => {
  const withDescription: AdminPlace = { ...original, place: { ...original.place, description: '창가 자리가 좋은 곳' } };

  it('앞뒤 공백을 없애고 NFC로 정규화해 보낸다', () => {
    const values = { ...toFormValues(original), description: '  카페가  ' };
    expect(toPlaceWrite(values, original)).toEqual({ description: '카페가' });
  });

  it('비우면 null로 지우고, 그대로면 보내지 않는다', () => {
    expect(toPlaceWrite({ ...toFormValues(withDescription), description: '  \n ' }, withDescription)).toEqual({
      description: null,
    });
    expect(toPlaceWrite(toFormValues(withDescription), withDescription)).toEqual({});
  });

  it('줄바꿈은 그대로 두고 500자를 넘으면 막는다', () => {
    expect(issues({ ...toFormValues(original), description: `${'가'.repeat(250)}\n${'나'.repeat(249)}` })).toEqual([]);
    expect(issues({ ...toFormValues(original), description: '가'.repeat(501) })).toEqual([
      expect.stringMatching(/^description:소개는 500자 이하/),
    ]);
  });

  it('저장할 수 없는 문자가 있으면 값을 고치지 않고 막는다', () => {
    const values = toFormValues(original);
    expect(issues({ ...values, name: '오브젝트\u0000룸', description: '소개 \uD83D' })).toEqual([
      expect.stringMatching(/^name:저장할 수 없는 문자/),
      expect.stringMatching(/^description:저장할 수 없는 문자/),
    ]);
    expect(
      issues({
        ...values,
        photos: [...values.photos, { kind: 'new', uploadId: 'u1', url: 'data:u1', source: '\u0000' }],
      }),
    ).toEqual([expect.stringMatching(/^photos:사진 출처에 저장할 수 없는 문자/)]);
    expect(issues({ ...values, description: '이모지 😀는 괜찮다' })).toEqual([]);
  });
});

describe('서버 필드 오류 문구', () => {
  it('계약(plasurf-docs #104)의 field·code 조합마다 안내를 고른다', () => {
    expect(placeErrorMessage('businessStatusSource', 'REQUIRED')).toContain('확인 출처가 필요');
    expect(placeErrorMessage('businessStatusVerifiedAt', 'REQUIRED')).toContain('확인 시각이 필요');
    expect(placeErrorMessage('businessStatusVerifiedAt', 'UNSUPPORTED_VALUE')).toContain('현재 이후일 수 없습니다');
    expect(placeErrorMessage('openedOn', 'REQUIRED')).toBe('개업일과 확인 출처를 함께 입력해 주세요.');
    expect(placeErrorMessage('openingSource', 'REQUIRED')).toBe('개업일과 확인 출처를 함께 입력해 주세요.');
    expect(placeErrorMessage('categoryCodes', 'UNSUPPORTED_VALUE')).toContain('사용 중지된 분류');
    expect(placeErrorMessage('labelCodes', 'UNSUPPORTED_VALUE')).toContain('사용 중지된 분류');
    expect(placeErrorMessage('primaryCategoryCode', 'UNSUPPORTED_VALUE')).toContain('대표 카테고리');
  });

  it('plasurf-docs #110·#112의 코드도 안내를 고른다', () => {
    expect(placeErrorMessage('name', 'TOO_LONG')).toBe('장소 이름은 100자 이하로 입력해 주세요.');
    expect(placeErrorMessage('openedOn', 'UNSUPPORTED_VALUE')).toContain('미래 날짜는 입력할 수 없습니다');
    expect(placeErrorMessage('categoryCodes', 'DUPLICATE')).toBe('같은 분류가 두 번 들어 있습니다.');
    expect(placeErrorMessage('businessStatusSource', 'REQUIRED')).toContain('기록된 출처는 지울 수 없습니다');
  });

  it('조합에 없는 코드는 코드별 일반 문구로 보인다', () => {
    expect(placeErrorMessage('name', 'REQUIRED')).toBe('입력해 주세요.');
    expect(placeErrorMessage('description', 'TOO_LONG')).toBe('500자 이하로 입력해 주세요.');
    expect(placeErrorMessage('something', 'UNSUPPORTED_VALUE')).toBe('입력값을 확인해 주세요.');
  });
});
