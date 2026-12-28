import { describe, expect, it } from 'vitest';
import type { PlaceWrite } from '../../domain/place';
import { todayInKorea } from '../../domain/placeRules';
import { ApiError } from '../errors';
import { ImageRejectedError } from './imageProcessing';
import { MOCK_PASSWORD, createMockBackend } from './mockBackend';

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('실패해야 합니다');
    },
    (error: ApiError) => error,
  );

async function signedIn(email = 'super@plasurf.test', now?: () => number) {
  // 테스트에서는 이미지 변환 대신 파일 이름을 URL로 쓴다.
  const backend = createMockBackend({ now, processImage: async (file) => `data:${(file as File).name}` });
  await backend.auth.login({ email, password: MOCK_PASSWORD });
  return backend;
}

/** 수정은 expectedVersion이 필수라 현재 버전을 읽어 함께 보낸다. */
async function patch(backend: Awaited<ReturnType<typeof signedIn>>, placeId: string, write: PlaceWrite) {
  const { version } = await backend.places.get(placeId);
  return backend.places.update(placeId, { ...write, expectedVersion: version });
}

const SEONGSU = { latitude: 37.5464, longitude: 127.0434 };
const NEW_PLACE = { name: '  새 카페 ', position: SEONGSU, categoryCodes: ['cafe'], primaryCategoryCode: 'cafe' };

describe('mock 장소 권한', () => {
  it('세션이 없으면 401, SUPERADMIN이 없으면 403', async () => {
    const backend = createMockBackend();
    expect((await failure(backend.places.search({}))).status).toBe(401);
    const { admin } = await backend.auth.login({ email: 'owner@plasurf.test', password: MOCK_PASSWORD });
    backend.dev.setRole(admin.id, 'SUPERADMIN', false);
    expect((await failure(backend.places.search({}))).status).toBe(403);
    expect((await failure(backend.taxonomy.listCategories())).status).toBe(403);
  });
});

describe('mock 장소 검색', () => {
  it('폐업 장소도 검색하고 이름 → ID 순으로 정렬한다', async () => {
    const backend = await signedIn();
    const all = await backend.places.search({ limit: 100 });
    expect(all.items.some((p) => p.businessStatus === 'closed')).toBe(true);
    const names = all.items.map((p) => p.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'ko')));
  });

  it('이름은 로캘이 아니라 유니코드 코드 포인트 순서로 정렬한다', async () => {
    const backend = await signedIn();
    // 코드 포인트: 'B'(U+42) < 'Z'(U+5A) < 'b'(U+62) < '가'(U+AC00) < '\uFFFD' < '😀'(U+1F600)
    // (로캘 정렬은 대소문자를 묶고, UTF-16 코드 단위 정렬은 이모지를 '\uFFFD'보다 앞에 둔다)
    const names = ['😀 정렬', '가 정렬', 'b 정렬', 'Z 정렬', '\uFFFD 정렬', 'B 정렬'];
    for (const name of names) await backend.places.create({ ...NEW_PLACE, name });
    const found = (await backend.places.search({ q: '정렬', limit: 100 })).items.map((p) => p.name);
    expect(found).toEqual(['B 정렬', 'Z 정렬', 'b 정렬', '가 정렬', '\uFFFD 정렬', '😀 정렬']);
  });

  it('장소명·도로명주소로 찾고 상태로 거른다', async () => {
    const backend = await signedIn();
    expect((await backend.places.search({ q: '연무장' })).items.map((p) => p.name).sort()).toEqual(
      ['테이블 포 투', '파운드 서울', '한 그릇 식당'].sort(),
    );
    const closed = await backend.places.search({ businessStatus: 'closed' });
    expect(closed.items.map((p) => p.name)).toEqual(['테이블 포 투']);
  });

  it('커서로 다음 페이지를 이어 읽는다', async () => {
    const backend = await signedIn();
    const first = await backend.places.search({ limit: 5 });
    const second = await backend.places.search({ limit: 5, cursor: first.nextCursor });
    expect(first.items).toHaveLength(5);
    expect(second.items[0]?.id).not.toBe(first.items[0]?.id);
  });
});

describe('mock 장소 등록·수정', () => {
  it('등록하면 이름을 정규화하고 영업 중 기본값과 행정구역을 채운다', async () => {
    const backend = await signedIn();
    const { place, businessStatusSource } = await backend.places.create(NEW_PLACE);
    expect(place.name).toBe('새 카페');
    expect(place.businessStatus).toBe('operating');
    expect(businessStatusSource).toBeNull();
    expect(place.region).toEqual({ sido: '서울특별시', sigungu: '성동구', eupmyeondong: '성수1가1동' });
  });

  it('지오코딩이 실패해도 저장하고 행정구역은 null', async () => {
    const backend = await signedIn();
    backend.dev.setGeocodingFailure(true);
    expect((await backend.places.create(NEW_PLACE)).place.region).toBeNull();
  });

  it('대표 카테고리가 고른 카테고리에 없으면 primaryCategoryCode UNSUPPORTED_VALUE', async () => {
    const backend = await signedIn();
    const error = await failure(backend.places.create({ ...NEW_PLACE, primaryCategoryCode: 'bar' }));
    expect(error.fieldErrors).toContainEqual({ field: 'primaryCategoryCode', code: 'UNSUPPORTED_VALUE' });
  });

  it('없는 분류는 categoryCodes·labelCodes UNSUPPORTED_VALUE', async () => {
    const backend = await signedIn();
    const error = await failure(
      backend.places.create({ ...NEW_PLACE, categoryCodes: ['cafe', 'nope'], labelCodes: ['nope_label'] }),
    );
    expect(error.fieldErrors).toEqual([
      { field: 'categoryCodes', code: 'UNSUPPORTED_VALUE' },
      { field: 'labelCodes', code: 'UNSUPPORTED_VALUE' },
    ]);
  });

  it('휴업·폐업에 확인 정보가 없으면 출처와 시각 각각 REQUIRED', async () => {
    const backend = await signedIn();
    const error = await failure(backend.places.create({ ...NEW_PLACE, businessStatus: 'closed' }));
    expect(error.fieldErrors).toEqual([
      { field: 'businessStatusSource', code: 'REQUIRED' },
      { field: 'businessStatusVerifiedAt', code: 'REQUIRED' },
    ]);
  });

  it('확인 정보는 없는 쪽만 REQUIRED, 미래 확인 시각은 UNSUPPORTED_VALUE', async () => {
    const backend = await signedIn();
    const noTime = await failure(
      backend.places.create({ ...NEW_PLACE, businessStatus: 'closed', businessStatusSource: '현장 확인' }),
    );
    expect(noTime.fieldErrors).toEqual([{ field: 'businessStatusVerifiedAt', code: 'REQUIRED' }]);
    const future = await failure(
      backend.places.create({
        ...NEW_PLACE,
        businessStatus: 'closed',
        businessStatusSource: '현장 확인',
        businessStatusVerifiedAt: new Date(Date.now() + 3_600_000).toISOString(),
      }),
    );
    expect(future.fieldErrors).toEqual([{ field: 'businessStatusVerifiedAt', code: 'UNSUPPORTED_VALUE' }]);
  });

  it('상태를 바꿀 때 새 확인 정보 없이 기존 출처만으로는 바꿀 수 없다', async () => {
    const backend = await signedIn();
    const closed = (await backend.places.search({ businessStatus: 'closed' })).items[0]!;
    const error = await failure(patch(backend, closed.id, { businessStatus: 'operating' }));
    expect(error.code).toBe('PLACE_INVALID');
    expect(error.fieldErrors).toEqual([
      { field: 'businessStatusSource', code: 'REQUIRED' },
      { field: 'businessStatusVerifiedAt', code: 'REQUIRED' },
    ]);
    const reopened = await patch(backend, closed.id, {
      businessStatus: 'operating',
      businessStatusSource: '재영업 현장 확인',
      businessStatusVerifiedAt: new Date(Date.now() - 60_000).toISOString(),
    });
    expect(reopened.place.businessStatus).toBe('operating');
  });

  it('생략한 필드는 유지하고 null은 지운다. 좌표가 바뀌면 행정구역을 다시 조회한다', async () => {
    const backend = await signedIn();
    const created = await backend.places.create({
      ...NEW_PLACE,
      roadAddress: '서울 성동구 서울숲2길 1',
      lotAddress: '성수동 1',
    });
    const updated = await patch(backend, created.place.id, {
      lotAddress: null,
      position: { latitude: 37.585, longitude: 126.982 },
    });
    expect(updated.place.roadAddress).toBe('서울 성동구 서울숲2길 1');
    expect(updated.place.lotAddress).toBeNull();
    expect(updated.place.region?.sigungu).toBe('종로구');
  });

  it('상세 위치는 코드 포인트 100자까지', async () => {
    const backend = await signedIn();
    await backend.places.create({ ...NEW_PLACE, locationDetail: '😀'.repeat(100) });
    const error = await failure(backend.places.create({ ...NEW_PLACE, locationDetail: '😀'.repeat(101) }));
    expect(error.fieldErrors).toContainEqual({ field: 'locationDetail', code: 'TOO_LONG' });
  });

  it('저장할 수 없는 문자는 고치지 않고 필드 오류로 거절한다', async () => {
    const backend = await signedIn();
    const error = await failure(
      backend.places.create({ ...NEW_PLACE, name: '새\u0000카페', openingSource: '\uDE00', openedOn: '2026-01-01' }),
    );
    expect(error.code).toBe('PLACE_INVALID');
    expect(error.fieldErrors).toContainEqual({ field: 'name', code: 'INVALID_FORMAT' });
    expect(error.fieldErrors).toContainEqual({ field: 'openingSource', code: 'INVALID_FORMAT' });
    const created = await backend.places.create({ ...NEW_PLACE, description: '이모지 😀' });
    expect(created.place.description).toBe('이모지 😀');
  });

  it('개업일과 출처는 함께. 한쪽만 있으면 값이 없는 쪽이 REQUIRED', async () => {
    const backend = await signedIn();
    const noSource = await failure(backend.places.create({ ...NEW_PLACE, openedOn: '2026-01-01' }));
    expect(noSource.fieldErrors).toEqual([{ field: 'openingSource', code: 'REQUIRED' }]);
    const noDate = await failure(backend.places.create({ ...NEW_PLACE, openingSource: '공지' }));
    expect(noDate.fieldErrors).toEqual([{ field: 'openedOn', code: 'REQUIRED' }]);
  });

  it('개업일은 한국 날짜 기준 오늘까지만. 늦으면 openedOn UNSUPPORTED_VALUE (plasurf-docs #110)', async () => {
    const backend = await signedIn();
    const future = await failure(
      backend.places.create({ ...NEW_PLACE, openedOn: '2999-01-01', openingSource: '개업 예정 공지' }),
    );
    expect(future.fieldErrors).toEqual([{ field: 'openedOn', code: 'UNSUPPORTED_VALUE' }]);
    const today = await backend.places.create({ ...NEW_PLACE, openedOn: todayInKorea(), openingSource: '현장 확인' });
    expect(today.openedOn).toBe(todayInKorea());
  });

  it('수정에서 저장된 개업일과 다른 날짜를 보내면서 출처를 생략하면 openingSource REQUIRED (plasurf-docs #128)', async () => {
    const backend = await signedIn();
    const { place } = await backend.places.create({ ...NEW_PLACE, openedOn: '2026-01-01', openingSource: '매장 공지' });

    const noSource = await failure(patch(backend, place.id, { openedOn: '2026-01-02' }));
    expect([noSource.code, noSource.fieldErrors]).toEqual([
      'PLACE_INVALID',
      [{ field: 'openingSource', code: 'REQUIRED' }],
    ]);
    expect((await backend.places.get(place.id)).openedOn).toBe('2026-01-01');

    // 같은 날짜는 출처를 생략할 수 있고, 출처만 고칠 수도 있다
    await patch(backend, place.id, { openedOn: '2026-01-01' });
    await patch(backend, place.id, { openingSource: '매장 공지와 운영자 답변' });
    // 다른 날짜는 기존과 같은 출처 문구를 함께 보내도 된다
    const moved = await patch(backend, place.id, { openedOn: '2026-01-02', openingSource: '매장 공지와 운영자 답변' });
    expect([moved.openedOn, moved.openingSource]).toEqual(['2026-01-02', '매장 공지와 운영자 답변']);
    // 정확한 날짜를 확인할 수 없으면 둘 다 null로 비운다
    const cleared = await patch(backend, place.id, { openedOn: null, openingSource: null });
    expect([cleared.openedOn, cleared.openingSource]).toEqual([null, null]);
  });

  it('개업일 출처 누락은 편집 버전이 일치한 뒤에 검사한다 (plasurf-docs #128)', async () => {
    const backend = await signedIn();
    const { place } = await backend.places.create({ ...NEW_PLACE, openedOn: '2026-01-01', openingSource: '매장 공지' });
    const stale = await failure(backend.places.update(place.id, { openedOn: '2026-01-02', expectedVersion: 'stale' }));
    expect(stale.code).toBe('PLACE_VERSION_CONFLICT');
  });

  it('등록 필수 필드 누락은 VALIDATION_FAILED, fieldErrors 없음 (plasurf-docs #110)', async () => {
    const backend = await signedIn();
    const { position: _position, ...noPosition } = NEW_PLACE;
    const { primaryCategoryCode: _primary, ...noPrimary } = NEW_PLACE;
    for (const write of [noPosition, noPrimary]) {
      const error = await failure(backend.places.create(write as PlaceWrite));
      expect([error.code, error.fieldErrors]).toEqual(['VALIDATION_FAILED', []]);
    }
  });

  it('이름은 정규화 후 1~100자. 넘으면 name TOO_LONG (plasurf-docs #112)', async () => {
    const backend = await signedIn();
    await backend.places.create({ ...NEW_PLACE, name: ` ${'😀'.repeat(100)} ` });
    const error = await failure(backend.places.create({ ...NEW_PLACE, name: '😀'.repeat(101) }));
    expect(error.fieldErrors).toEqual([{ field: 'name', code: 'TOO_LONG' }]);
  });

  it('분류 코드 반복은 DUPLICATE, 형식이 틀린 코드는 UNSUPPORTED_VALUE, 없는 영업 상태는 UNSUPPORTED_VALUE', async () => {
    const backend = await signedIn();
    const error = await failure(
      backend.places.create({
        ...NEW_PLACE,
        categoryCodes: ['cafe', 'cafe'],
        labelCodes: ['Bad-Code'],
        businessStatus: 'unknown' as PlaceWrite['businessStatus'],
      }),
    );
    expect(error.fieldErrors).toEqual([
      { field: 'categoryCodes', code: 'DUPLICATE' },
      { field: 'labelCodes', code: 'UNSUPPORTED_VALUE' },
      { field: 'businessStatus', code: 'UNSUPPORTED_VALUE' },
    ]);
  });

  it('저장된 영업 상태 확인 정보는 null로 지울 수 없다. 비어 있으면 null을 보내도 된다 (plasurf-docs #112)', async () => {
    const backend = await signedIn();
    // 영업 중이면서 확인 기록이 있는 장소: 상태 규칙이 아니라 '기록 삭제 금지' 규칙으로 거절돼야 한다.
    const verified = await backend.places.create({
      ...NEW_PLACE,
      businessStatusSource: '현장 확인',
      businessStatusVerifiedAt: new Date(Date.now() - 60_000).toISOString(),
    });
    const error = await failure(
      patch(backend, verified.place.id, { businessStatusSource: null, businessStatusVerifiedAt: null }),
    );
    expect(error.fieldErrors).toEqual([
      { field: 'businessStatusSource', code: 'REQUIRED' },
      { field: 'businessStatusVerifiedAt', code: 'REQUIRED' },
    ]);
    const created = await backend.places.create(NEW_PLACE);
    const kept = await patch(backend, created.place.id, { businessStatusSource: null, businessStatusVerifiedAt: null });
    expect(kept.businessStatusSource).toBeNull();
  });
});

describe('mock 주소 정규화', () => {
  it('주소의 연속 공백을 한 칸으로 줄이고, 비우면 null', async () => {
    const backend = await signedIn();
    const created = await backend.places.create({
      ...NEW_PLACE,
      roadAddress: '  서울 성동구\t\t서울숲2길   18 ',
      lotAddress: '   ',
    });
    expect([created.place.roadAddress, created.place.lotAddress]).toEqual(['서울 성동구 서울숲2길 18', null]);
  });
});

describe('mock 분류', () => {
  it('코드 형식과 중복을 검사한다', async () => {
    const backend = await signedIn();
    const format = await failure(
      backend.taxonomy.createCategory({ code: 'Dessert', name: '디저트', iconCode: 'coffee' }),
    );
    expect(format.fieldErrors).toContainEqual({ field: 'code', code: 'INVALID_FORMAT' });
    const dup = await failure(backend.taxonomy.createCategory({ code: 'cafe', name: '카페2', iconCode: 'coffee' }));
    expect(dup.status).toBe(409);
    // 수정 경로의 코드 형식 오류는 404가 아니라 fieldErrors 없는 400이다.
    const path = await failure(backend.taxonomy.updateLabel('Bad-Code', { name: 'x' }));
    expect([path.status, path.code, path.fieldErrors]).toEqual([400, 'VALIDATION_FAILED', []]);
  });

  it('아이콘 코드: 생략은 VALIDATION_FAILED, 지원 목록 밖은 UNSUPPORTED_VALUE', async () => {
    const backend = await signedIn();
    const missing = await failure(
      backend.taxonomy.createCategory({ code: 'dessert', name: '디저트' } as Parameters<
        typeof backend.taxonomy.createCategory
      >[0]),
    );
    expect([missing.code, missing.fieldErrors]).toEqual(['VALIDATION_FAILED', []]);
    const unknown = await failure(
      backend.taxonomy.createCategory({ code: 'dessert', name: '디저트', iconCode: 'cake' }),
    );
    expect([unknown.code, unknown.fieldErrors]).toEqual([
      'TAXONOMY_INVALID',
      [{ field: 'iconCode', code: 'UNSUPPORTED_VALUE' }],
    ]);
  });

  it('이름: 저장할 수 없는 문자는 INVALID_FORMAT, 정규화 후 50자까지, 비면 REQUIRED', async () => {
    const backend = await signedIn();
    const unstorable = await failure(
      backend.taxonomy.createLabel({ code: 'night', name: '심야\u0000', type: 'atmosphere' }),
    );
    expect(unstorable.fieldErrors).toEqual([{ field: 'name', code: 'INVALID_FORMAT' }]);
    const tooLong = await failure(
      backend.taxonomy.createCategory({ code: 'dessert', name: 'ㄱ'.repeat(51), iconCode: 'coffee' }),
    );
    expect([tooLong.code, tooLong.fieldErrors]).toEqual(['TAXONOMY_INVALID', [{ field: 'name', code: 'TOO_LONG' }]]);
    const blank = await failure(backend.taxonomy.updateLabel('parking', { name: '  ' }));
    expect(blank.fieldErrors).toEqual([{ field: 'name', code: 'REQUIRED' }]);
    // 앞뒤 공백은 길이에 넣지 않고, 내부 공백은 남긴다.
    const created = await backend.taxonomy.createCategory({
      code: 'dessert',
      name: `  ${'ㄱ'.repeat(24)}  ${'ㄴ'.repeat(24)}  `,
      iconCode: 'coffee',
    });
    expect(created.name).toBe(`${'ㄱ'.repeat(24)}  ${'ㄴ'.repeat(24)}`);
  });

  it('등록에서 이름 누락·비문자열, 불리언이 아닌 active는 VALIDATION_FAILED, active 생략은 활성', async () => {
    const backend = await signedIn();
    type LabelInput = Parameters<typeof backend.taxonomy.createLabel>[0];
    const noName = await failure(
      backend.taxonomy.createLabel({ code: 'night', type: 'atmosphere' } as unknown as LabelInput),
    );
    expect([noName.code, noName.fieldErrors]).toEqual(['VALIDATION_FAILED', []]);
    const nullActive = await failure(
      backend.taxonomy.updateLabel('parking', { active: null } as unknown as { active: boolean }),
    );
    expect(nullActive.code).toBe('VALIDATION_FAILED');
    const created = await backend.taxonomy.createLabel({ code: 'night', name: '심야', type: 'atmosphere' });
    expect(created.active).toBe(true);
  });

  it('레이블 목록은 code 오름차순이다', async () => {
    const backend = await signedIn();
    await backend.taxonomy.createLabel({ code: 'a_first', name: '하하', type: 'atmosphere' });
    const codes = (await backend.taxonomy.listLabels()).items.map((l) => l.code);
    expect(codes).toEqual([...codes].sort());
    expect(codes[0]).toBe('a_first');
  });

  it('아이콘 13종을 받고, 초기 카테고리는 정책의 기본 아이콘을 쓴다', async () => {
    const backend = await signedIn();
    const created = await backend.taxonomy.createCategory({ code: 'pharmacy', name: '약국', iconCode: 'stethoscope' });
    expect(created.iconCode).toBe('stethoscope');
    const icons = Object.fromEntries((await backend.taxonomy.listCategories()).items.map((c) => [c.code, c.iconCode]));
    expect(icons).toMatchObject({
      restaurant: 'utensils',
      cafe: 'coffee',
      bar: 'wine',
      shopping: 'shopping-bag',
      services: 'scissors',
      culture: 'palette',
      sports: 'dumbbell',
      travel: 'plane',
      health: 'stethoscope',
      education: 'graduation-cap',
      other: 'map-pin',
    });
  });

  it('설명은 선택 입력이고 정규화 후 500자까지, 비우면 null', async () => {
    const backend = await signedIn();
    const created = await backend.taxonomy.createCategory({
      code: 'dessert',
      name: '디저트',
      iconCode: 'coffee',
      description: '  케이크 \u0065\u0301  ',
    });
    expect(created.description).toBe('케이크 \u00e9');
    const kept = await backend.taxonomy.updateCategory('dessert', { name: '디저트 가게' });
    expect(kept.description).toBe('케이크 \u00e9');
    const cleared = await backend.taxonomy.updateCategory('dessert', { description: '   ' });
    expect(cleared.description).toBeNull();
    const plain = await backend.taxonomy.createLabel({
      code: 'late_night',
      name: '심야 영업',
      type: 'visit_condition',
    });
    expect(plain.description).toBeNull();
    const tooLong = await failure(backend.taxonomy.updateLabel('late_night', { description: 'ㄱ'.repeat(501) }));
    expect([tooLong.code, tooLong.fieldErrors]).toEqual([
      'TAXONOMY_INVALID',
      [{ field: 'description', code: 'TOO_LONG' }],
    ]);
    expect(
      (await backend.taxonomy.updateLabel('late_night', { description: 'ㄱ'.repeat(500) })).description,
    ).toHaveLength(500);
  });

  it('레이블 타입: 등록 필수, 목록 밖은 UNSUPPORTED_VALUE, 바꿔도 장소 연결은 유지', async () => {
    const backend = await signedIn();
    const missing = await failure(
      backend.taxonomy.createLabel({ code: 'late_night', name: '심야 영업' } as Parameters<
        typeof backend.taxonomy.createLabel
      >[0]),
    );
    expect([missing.code, missing.fieldErrors]).toEqual(['VALIDATION_FAILED', []]);
    const unknown = await failure(
      backend.taxonomy.createLabel({ code: 'late_night', name: '심야 영업', type: 'mood' as 'atmosphere' }),
    );
    expect(unknown.fieldErrors).toEqual([{ field: 'type', code: 'UNSUPPORTED_VALUE' }]);

    const before = (await backend.taxonomy.listLabels()).items.find((l) => l.code === 'outdoor_seating')!;
    const changed = await backend.taxonomy.updateLabel('outdoor_seating', { type: 'atmosphere' });
    expect([changed.type, changed.placeCount]).toEqual(['atmosphere', before.placeCount]);
  });

  it('초기 카테고리는 정책의 11개다', async () => {
    const backend = await signedIn();
    const codes = (await backend.taxonomy.listCategories()).items.map((c) => c.code);
    expect(codes).toEqual([
      'restaurant',
      'cafe',
      'bar',
      'shopping',
      'services',
      'culture',
      'sports',
      'travel',
      'health',
      'education',
      'other',
    ]);
  });

  it('사용 장소 수를 함께 준다', async () => {
    const backend = await signedIn();
    const cafe = (await backend.taxonomy.listCategories()).items.find((c) => c.code === 'cafe')!;
    expect(cafe.placeCount).toBeGreaterThan(cafe.primaryPlaceCount);
  });

  it('대표로 쓰는 장소가 있으면 비활성화는 409 CATEGORY_STILL_PRIMARY', async () => {
    const backend = await signedIn();
    const error = await failure(backend.taxonomy.updateCategory('cafe', { active: false }));
    expect(error.code).toBe('CATEGORY_STILL_PRIMARY');
    expect(error.details.affectedPlaceCount).toBe(
      (await backend.places.search({ primaryCategoryCode: 'cafe', limit: 100 })).items.length,
    );
  });

  it('일반 카테고리로만 붙은 분류는 비활성화되고, 기존 연결은 유지·저장된다', async () => {
    const backend = await signedIn();
    await backend.taxonomy.createCategory({ code: 'dessert', name: '디저트', iconCode: 'coffee' });
    const target = (await backend.places.search({ q: '오후의 여백' })).items[0]!;
    await patch(backend, target.id, { categoryCodes: ['cafe', 'dessert'], primaryCategoryCode: 'cafe' });
    await backend.taxonomy.updateCategory('dessert', { active: false });

    const error = await failure(
      backend.places.create({ ...NEW_PLACE, categoryCodes: ['dessert'], primaryCategoryCode: 'dessert' }),
    );
    expect(error.fieldErrors).toEqual([
      { field: 'categoryCodes', code: 'UNSUPPORTED_VALUE' },
      { field: 'primaryCategoryCode', code: 'UNSUPPORTED_VALUE' },
    ]);
    const kept = await patch(backend, target.id, { name: '오후의 여백 2' });
    expect(kept.place.categories.map((c) => c.code)).toContain('dessert');
    // 붙어 있던 중지 카테고리는 유지할 수 있지만 새 대표로 지정할 수는 없다.
    const primary = await failure(patch(backend, target.id, { primaryCategoryCode: 'dessert' }));
    expect(primary.fieldErrors).toEqual([{ field: 'primaryCategoryCode', code: 'UNSUPPORTED_VALUE' }]);
  });

  it('장소 검색을 대표 카테고리로 거른다', async () => {
    const backend = await signedIn();
    const culture = await backend.places.search({ primaryCategoryCode: 'culture', limit: 100 });
    expect(culture.items.length).toBeGreaterThan(0);
    expect(culture.items.every((p) => p.primaryCategory.code === 'culture')).toBe(true);
  });
});

const image = (name: string, type = 'image/jpeg', size = 1000) => new File([new Uint8Array(size)], name, { type });

/** 업로드 주소 발급 → 전송 → 처리 완료까지 기다린다. */
async function uploadReady(backend: Awaited<ReturnType<typeof signedIn>>, name: string) {
  const { uploadId } = await backend.places.createPhotoUpload({ contentType: 'image/jpeg', sizeBytes: 1000 });
  const { processed } = await backend.places.transferPhotoUpload(uploadId, image(name));
  await processed;
  return uploadId;
}

describe('mock 장소 사진 업로드', () => {
  it('업로드 주소 발급 전에 형식·용량을 확인한다', async () => {
    const backend = await signedIn();
    const gif = await failure(backend.places.createPhotoUpload({ contentType: 'image/gif', sizeBytes: 10 }));
    expect(gif.fieldErrors).toEqual([{ field: 'contentType', code: 'UNSUPPORTED_TYPE' }]);
    const large = await failure(
      backend.places.createPhotoUpload({ contentType: 'image/jpeg', sizeBytes: 20 * 1024 * 1024 + 1 }),
    );
    expect(large.fieldErrors).toEqual([{ field: 'sizeBytes', code: 'TOO_LARGE' }]);
    const heic = await failure(backend.places.createPhotoUpload({ contentType: 'image/heic', sizeBytes: 10 }));
    expect(heic.fieldErrors).toEqual([{ field: 'contentType', code: 'UNSUPPORTED_TYPE' }]);
    const limit = await backend.places.createPhotoUpload({ contentType: 'image/webp', sizeBytes: 20 * 1024 * 1024 });
    expect(limit.status).toBe('pending');
  });

  it('발급 직후 pending, 처리 후 ready와 미리보기 URL', async () => {
    const backend = await signedIn();
    const created = await backend.places.createPhotoUpload({ contentType: 'image/jpeg', sizeBytes: 10 });
    expect(created.status).toBe('pending');
    expect(created.upload.method).toBe('PUT');
    expect((await backend.places.getPhotoUpload(created.uploadId)).status).toBe('pending');
    const { processed } = await backend.places.transferPhotoUpload(created.uploadId, image('a.jpg'));
    await processed;
    expect(await backend.places.getPhotoUpload(created.uploadId)).toEqual({
      uploadId: created.uploadId,
      status: 'ready',
      errorCode: null,
      previewUrl: 'data:a.jpg',
    });
  });

  it('변환 실패는 failed와 errorCode', async () => {
    const backend = await signedIn();
    backend.dev.setPhotoProcessingFailure(true);
    const { uploadId } = await backend.places.createPhotoUpload({ contentType: 'image/png', sizeBytes: 10 });
    await (
      await backend.places.transferPhotoUpload(uploadId, image('b.png'))
    ).processed;
    expect(await backend.places.getPhotoUpload(uploadId)).toMatchObject({
      status: 'failed',
      errorCode: 'PROCESSING_FAILED',
    });
  });

  it('업로드 뒤 서버 판정으로 거절되면 그 코드가 errorCode다(애니메이션·픽셀 상한)', async () => {
    for (const code of ['UNSUPPORTED_TYPE', 'TOO_LARGE'] as const) {
      const backend = createMockBackend({
        processImage: () => Promise.reject(new ImageRejectedError(code)),
      });
      await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD });
      const { uploadId } = await backend.places.createPhotoUpload({ contentType: 'image/png', sizeBytes: 10 });
      await (
        await backend.places.transferPhotoUpload(uploadId, image('b.png'))
      ).processed;
      expect(await backend.places.getPhotoUpload(uploadId)).toMatchObject({ status: 'failed', errorCode: code });
    }
  });

  it('다른 관리자의 업로드는 404', async () => {
    const backend = await signedIn();
    const uploadId = await uploadReady(backend, 'a.jpg');
    await backend.auth.login({ email: 'owner@plasurf.test', password: MOCK_PASSWORD });
    expect((await failure(backend.places.getPhotoUpload(uploadId))).status).toBe(404);
  });

  it('미첨부 기한이 지나면 deleting', async () => {
    let now = Date.now();
    const backend = await signedIn('super@plasurf.test', () => now);
    const uploadId = await uploadReady(backend, 'a.jpg');
    now += 25 * 60 * 60 * 1000;
    await backend.auth.login({ email: 'super@plasurf.test', password: MOCK_PASSWORD }); // 세션도 만료됐으므로
    expect((await backend.places.getPhotoUpload(uploadId)).status).toBe('deleting');
  });
});

describe('mock 장소 사진 연결', () => {
  it('새 사진은 uploadId(+선택 출처), 순서대로 연결하고 첫 번째가 대표다', async () => {
    const backend = await signedIn();
    const a = await uploadReady(backend, 'a.jpg');
    const b = await uploadReady(backend, 'b.jpg');
    const created = await backend.places.create({
      ...NEW_PLACE,
      photos: [{ uploadId: b, source: ' 운영사 제공 ' }, { uploadId: a }],
    });
    expect(created.place.photos.map((p) => [p.url, p.source])).toEqual([
      ['data:b.jpg', '운영사 제공'],
      ['data:a.jpg', null],
    ]);
    expect((await backend.places.getPhotoUpload(a)).status).toBe('attached');
    const summary = (await backend.places.search({ q: '새 카페' })).items[0]!;
    expect(summary.photo?.url).toBe('data:b.jpg');

    // 기존 사진은 photoId로 순서만 바꾼다.
    const [first, second] = created.place.photos;
    const reordered = await patch(backend, created.place.id, {
      photos: [{ photoId: second!.id }, { photoId: first!.id }],
    });
    expect(reordered.place.photos[0]!.id).toBe(second!.id);
  });

  it('photos를 생략하면 유지, []는 모두 제거', async () => {
    const backend = await signedIn();
    const a = await uploadReady(backend, 'a.jpg');
    const created = await backend.places.create({ ...NEW_PLACE, photos: [{ uploadId: a }] });
    expect((await patch(backend, created.place.id, { name: '이름만' })).place.photos).toHaveLength(1);
    expect((await patch(backend, created.place.id, { photos: [] })).place.photos).toHaveLength(0);
    expect(backend.getState().photos).toHaveLength(0);
  });

  it('준비되지 않았거나 이미 쓴 업로드는 409 PLACE_PHOTO_UPLOAD_UNAVAILABLE', async () => {
    const backend = await signedIn();
    const { uploadId: pending } = await backend.places.createPhotoUpload({ contentType: 'image/jpeg', sizeBytes: 10 });
    const notReady = await failure(backend.places.create({ ...NEW_PLACE, photos: [{ uploadId: pending }] }));
    expect([notReady.status, notReady.code]).toEqual([409, 'PLACE_PHOTO_UPLOAD_UNAVAILABLE']);

    const used = await uploadReady(backend, 'a.jpg');
    await backend.places.create({ ...NEW_PLACE, photos: [{ uploadId: used }] });
    expect((await failure(backend.places.create({ ...NEW_PLACE, photos: [{ uploadId: used }] }))).status).toBe(409);
  });

  it('5장 초과·중복은 400, 다른 장소의 photoId는 쓸 수 없다', async () => {
    const backend = await signedIn();
    const ids = [];
    for (let i = 0; i < 6; i += 1) ids.push(await uploadReady(backend, `${i}.jpg`));
    const tooMany = await failure(
      backend.places.create({ ...NEW_PLACE, photos: ids.map((uploadId) => ({ uploadId })) }),
    );
    expect(tooMany.fieldErrors).toContainEqual({ field: 'photos', code: 'TOO_MANY' });
    const dup = await failure(
      backend.places.create({ ...NEW_PLACE, photos: [{ uploadId: ids[0]! }, { uploadId: ids[0]! }] }),
    );
    expect(dup.fieldErrors).toContainEqual({ field: 'photos', code: 'DUPLICATE' });

    const first = await backend.places.create({ ...NEW_PLACE, photos: [{ uploadId: ids[1]! }] });
    const second = await backend.places.create(NEW_PLACE);
    const foreign = await failure(
      patch(backend, second.place.id, { photos: [{ photoId: first.place.photos[0]!.id }] }),
    );
    expect(foreign.fieldErrors).toContainEqual({ field: 'photos', code: 'UNKNOWN_PHOTO' });
  });
});

describe('mock 장소 편집 버전 (PATCH expectedVersion)', () => {
  it('저장할 때마다 버전이 오르고, 이전 버전으로 수정하면 409 PLACE_VERSION_CONFLICT이며 아무것도 바뀌지 않는다', async () => {
    const backend = await signedIn();
    const created = await backend.places.create(NEW_PLACE);
    expect(created.version).toBe('1');

    const saved = await backend.places.update(created.place.id, { name: 'A', expectedVersion: '1' });
    expect(saved.version).toBe('2');

    const stale = await failure(backend.places.update(created.place.id, { name: 'B', expectedVersion: '1' }));
    expect([stale.status, stale.code]).toEqual([409, 'PLACE_VERSION_CONFLICT']);
    expect((await backend.places.get(created.place.id)).place.name).toBe('A');
  });

  it('expectedVersion이 없으면 400', async () => {
    const backend = await signedIn();
    const created = await backend.places.create(NEW_PLACE);
    const error = await failure(backend.places.update(created.place.id, { name: 'A' }));
    // 필수 필드 누락은 요청 형식 오류: VALIDATION_FAILED, fieldErrors 없음 (plasurf-docs #110)
    expect([error.status, error.code, error.fieldErrors]).toEqual([400, 'VALIDATION_FAILED', []]);
  });

  it('본문만으로 판단할 수 있는 값 오류는 편집 버전보다 먼저, 저장 상태가 필요한 오류는 버전 뒤에 검사한다', async () => {
    const backend = await signedIn();
    const created = await backend.places.create(NEW_PLACE);
    const stale = { expectedVersion: 'stale' };
    const blank = await failure(backend.places.update(created.place.id, { ...stale, name: '   ' }));
    expect([blank.code, blank.fieldErrors]).toEqual(['PLACE_INVALID', [{ field: 'name', code: 'REQUIRED' }]]);
    const unknownPhoto = await failure(
      backend.places.update(created.place.id, { ...stale, photos: [{ photoId: 'not-linked' }] }),
    );
    expect(unknownPhoto.code).toBe('PLACE_VERSION_CONFLICT');
  });

  it('다른 관리자 수정 흉내는 버전을 올린다', async () => {
    const backend = await signedIn();
    const created = await backend.places.create(NEW_PLACE);
    backend.dev.simulateConcurrentPlaceEdit(created.place.id);
    const latest = await backend.places.get(created.place.id);
    expect(latest.version).toBe('2');
    expect(latest.place.name).toBe('새 카페 (본점)');
  });
});

describe('mock 장소 소개', () => {
  it('등록에서 생략하면 null, 정규화해 저장하고 수정에서 생략하면 유지한다', async () => {
    const backend = await signedIn();
    expect((await backend.places.create(NEW_PLACE)).place.description).toBeNull();
    const { place } = await backend.places.create({ ...NEW_PLACE, description: '  조용한 작업 카페  ' });
    expect(place.description).toBe('조용한 작업 카페');
    const kept = await patch(backend, place.id, { name: '이름만 바꿈' });
    expect(kept.place.description).toBe('조용한 작업 카페');
  });

  it('빈 문자열이나 null은 소개를 비우고, 소개가 바뀌면 편집 버전이 오른다', async () => {
    const backend = await signedIn();
    const { place, version } = await backend.places.create({ ...NEW_PLACE, description: '소개' });
    const changed = await patch(backend, place.id, { description: '새 소개' });
    expect(Number(changed.version)).toBeGreaterThan(Number(version));
    expect((await patch(backend, place.id, { description: '   ' })).place.description).toBeNull();
  });

  it('500자를 넘으면 400 PLACE_INVALID와 description TOO_LONG', async () => {
    const backend = await signedIn();
    const error = await failure(backend.places.create({ ...NEW_PLACE, description: '가'.repeat(501) }));
    expect([error.status, error.code]).toEqual([400, 'PLACE_INVALID']);
    expect(error.fieldErrors).toContainEqual({ field: 'description', code: 'TOO_LONG' });
  });
});
