import { todayInKorea } from '../../domain/placeRules';
import { mockReverseGeocode } from './geocoding';
import type { MockCategoryRecord, MockLabelRecord, MockPlaceRecord } from './store';

/**
 * 초기 카테고리 11개와 분류 기준은 정책(policies/product-policy.md#공용-장소-정보)을 따른다.
 * 아이콘 선택지는 아직 6개뿐이라 카테고리별 아이콘이 정해질 때까지 기존 아이콘을 나눠 쓴다(임시).
 * 성수동 장소 1~14는 회원 웹(plasurf-web) mock 카탈로그와 맞춘다. 모두 가상의 장소다.
 * 15~18은 관리 화면의 경계 사례를 위해 추가했다.
 */
export const SEED_CATEGORIES: MockCategoryRecord[] = [
  category('restaurant', '음식점', 'utensils', 10, '식사나 조리 음식 판매가 중심인 곳'),
  category('cafe', '카페·디저트', 'coffee', 20, '음료 또는 빵·떡·아이스크림 등 디저트 판매가 중심인 곳'),
  category('bar', '술집', 'wine', 30, '주류를 즐기는 것이 중심인 곳'),
  category('shopping', '쇼핑', 'book', 40, '의류·식료품·책·생활용품 등 상품을 둘러보거나 구매하는 곳'),
  category('services', '생활편의', 'palette', 50, '미용·세탁·수리·사진 촬영 등 생활 서비스를 받는 곳'),
  category('culture', '문화·여가', 'palette', 60, '전시·공연을 보거나 노래·게임 등 여가 활동을 즐기는 곳'),
  category('sports', '스포츠', 'trees', 70, '운동을 하거나 스포츠를 배우는 곳'),
  category('travel', '여행·숙박', 'trees', 80, '숙박·캠핑 시설이나 여행 서비스를 이용하는 곳'),
  category('health', '의료·건강', 'palette', 90, '진료를 받거나 의약품·의료기기를 구하는 곳. 동물병원 포함'),
  category('education', '교육', 'book', 100, '수업을 듣거나 자습 공간을 이용하는 곳'),
  category('other', '기타', 'palette', 110, '장소의 주된 용도를 확인한 뒤 별도로 분류하는 곳'),
];

export const SEED_LABELS: MockLabelRecord[] = [
  { code: 'outdoor_seating', name: '야외 좌석', type: 'amenity', description: null, active: true },
  {
    code: 'pet_friendly',
    name: '반려동물 동반',
    type: 'visit_condition',
    description: '매장 공지나 직접 확인으로 반려동물 입장이 허용된 곳',
    active: true,
  },
  { code: 'parking', name: '주차 가능', type: 'amenity', description: null, active: true },
  {
    code: 'vegan',
    name: '비건 메뉴',
    type: 'menu',
    description: '동물성 재료를 쓰지 않은 메뉴가 있는 곳',
    active: true,
  },
  { code: 'reservation', name: '예약 가능', type: 'visit_condition', description: null, active: true },
  { code: 'quiet', name: '조용한 공간', type: 'atmosphere', description: null, active: false },
];

function category(
  code: string,
  name: string,
  iconCode: string,
  sortOrder: number,
  description: string,
): MockCategoryRecord {
  return { code, name, description, iconCode, sortOrder, active: true };
}

type SeedPlace = Partial<MockPlaceRecord> &
  Pick<MockPlaceRecord, 'name' | 'latitude' | 'longitude' | 'categoryCodes'> & { n: number };

const CREATED_AT = '2026-11-01T00:00:00.000Z';

export function seedPlaces(now: number): MockPlaceRecord[] {
  const daysAgo = (days: number) => todayInKorea(now - days * 24 * 60 * 60 * 1000);
  const seeds: SeedPlace[] = [
    {
      n: 1,
      name: '오후의 여백',
      roadAddress: '서울 성동구 서울숲2길 18',
      latitude: 37.5464,
      longitude: 127.0434,
      categoryCodes: ['cafe'],
      labelCodes: ['outdoor_seating'],
    },
    {
      n: 2,
      name: '파운드 서울',
      roadAddress: '서울 성동구 연무장길 32',
      latitude: 37.5432,
      longitude: 127.0527,
      categoryCodes: ['cafe'],
    },
    {
      n: 3,
      name: '페이지 성수',
      roadAddress: '서울 성동구 서울숲길 24',
      latitude: 37.5498,
      longitude: 127.0452,
      categoryCodes: ['shopping', 'cafe'],
      labelCodes: ['quiet'],
    },
    {
      n: 4,
      name: '리틀 가든',
      roadAddress: '서울 성동구 왕십리로 84',
      latitude: 37.5448,
      longitude: 127.0401,
      categoryCodes: ['restaurant'],
      labelCodes: ['vegan', 'reservation'],
    },
    {
      n: 5,
      name: '서울숲',
      roadAddress: '서울 성동구 뚝섬로 273',
      latitude: 37.5445,
      longitude: 127.0374,
      categoryCodes: ['culture'],
      labelCodes: ['pet_friendly', 'parking'],
    },
    {
      n: 6,
      name: '온도 로스터스',
      roadAddress: '서울 성동구 성수이로 68',
      latitude: 37.5415,
      longitude: 127.0571,
      categoryCodes: ['cafe'],
      // 휴업 후 재영업을 확인한 예
      businessStatusSource: '전화 확인 (재영업)',
      businessStatusVerifiedAt: '2026-10-02T02:00:00.000Z',
    },
    {
      n: 7,
      name: '오브젝트 룸',
      roadAddress: '서울 성동구 성수일로 42',
      latitude: 37.5475,
      longitude: 127.0516,
      categoryCodes: ['culture', 'cafe'],
    },
    {
      n: 8,
      name: '테이블 포 투',
      roadAddress: '서울 성동구 연무장5길 12',
      latitude: 37.5454,
      longitude: 127.0553,
      categoryCodes: ['restaurant'],
      businessStatus: 'closed',
      businessStatusSource: '현장 확인 (운영팀)',
      businessStatusVerifiedAt: '2026-11-20T05:00:00.000Z',
    },
    {
      n: 9,
      name: '브루 랩 성수',
      roadAddress: '서울 성동구 성수이로7길 21',
      latitude: 37.5441,
      longitude: 127.0498,
      categoryCodes: ['cafe'],
    },
    {
      n: 10,
      name: '종이와 잉크',
      roadAddress: '서울 성동구 서울숲4길 9',
      latitude: 37.5487,
      longitude: 127.0478,
      categoryCodes: ['shopping'],
    },
    {
      n: 11,
      name: '한 그릇 식당',
      roadAddress: '서울 성동구 연무장7길 15',
      latitude: 37.5426,
      longitude: 127.0462,
      categoryCodes: ['restaurant'],
    },
    {
      n: 12,
      name: '뚝섬 피크닉 마당',
      roadAddress: '서울 성동구 뚝섬로 290',
      latitude: 37.5408,
      longitude: 127.0425,
      categoryCodes: ['culture'],
      businessStatus: 'temporarilyClosed',
      businessStatusSource: '구청 공지',
      businessStatusVerifiedAt: '2026-11-28T00:00:00.000Z',
      labelCodes: ['pet_friendly'],
    },
    {
      n: 13,
      name: '갤러리 소소',
      roadAddress: '서울 성동구 성수일로8길 30',
      latitude: 37.5469,
      longitude: 127.0538,
      categoryCodes: ['culture'],
    },
    {
      n: 14,
      name: '골목 끝 바',
      roadAddress: '서울 성동구 성수이로14길 6',
      latitude: 37.5451,
      longitude: 127.0559,
      categoryCodes: ['bar'],
    },
    // 지번주소만 있고 최근 개업한 예 (OPEN 대상)
    {
      n: 15,
      name: '북촌 한옥 찻집',
      description: '오래된 한옥을 고친 찻집입니다. 마당이 보이는 창가 자리에서 계절 차와 다과를 냅니다.',
      lotAddress: '서울 종로구 삼청동 35-1',
      locationDetail: '골목 안쪽 파란 대문',
      latitude: 37.5852,
      longitude: 126.9818,
      categoryCodes: ['cafe'],
      openedOn: daysAgo(10),
      openingSource: '운영사 공지',
    },
    // 주소가 없고 행정구역도 시·군·구까지만 확인된 예
    {
      n: 16,
      name: '망원 한강 쉼터',
      latitude: 37.556,
      longitude: 126.895,
      categoryCodes: ['other'],
      labelCodes: ['outdoor_seating'],
    },
    // 행정구역을 확인하지 못한 예
    {
      n: 17,
      name: '탑동 바다 서점',
      roadAddress: '제주특별자치도 제주시 탑동로 2',
      latitude: 33.5156,
      longitude: 126.5219,
      categoryCodes: ['shopping'],
    },
    {
      n: 18,
      name: '신사 와인 셀러',
      description: '내추럴 와인을 중심으로 고른 지하 셀러입니다.\n잔으로 주문할 수 있는 와인이 매주 바뀝니다.',
      roadAddress: '서울 강남구 압구정로10길 5',
      locationDetail: '지하 1층',
      latitude: 37.5243,
      longitude: 127.0227,
      categoryCodes: ['bar', 'restaurant'],
      labelCodes: ['reservation'],
    },
  ];

  return seeds.map(({ n, ...seed }) => ({
    id: `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    roadAddress: null,
    lotAddress: null,
    locationDetail: null,
    description: null,
    region: mockReverseGeocode({ latitude: seed.latitude, longitude: seed.longitude }),
    primaryCategoryCode: seed.categoryCodes[0]!,
    labelCodes: [],
    businessStatus: 'operating',
    businessStatusSource: null,
    businessStatusVerifiedAt: null,
    openedOn: null,
    openingSource: null,
    photoIds: [],
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...seed,
  }));
}
