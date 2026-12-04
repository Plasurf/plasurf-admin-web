import type { GeoPosition, PlaceRegion } from '../../domain/place';

/**
 * SGIS 리버스 지오코딩을 흉내 낸다. 표에 있는 행정동 중심에서 가까우면 읍·면·동까지,
 * 조금 멀면 시·군·구까지만 확인하고, 그 밖은 확인하지 못한 것(null)으로 둔다.
 */
const DONG_CENTERS: { sido: string; sigungu: string; eupmyeondong: string; latitude: number; longitude: number }[] = [
  { sido: '서울특별시', sigungu: '성동구', eupmyeondong: '성수1가1동', latitude: 37.5468, longitude: 127.043 },
  { sido: '서울특별시', sigungu: '성동구', eupmyeondong: '성수1가2동', latitude: 37.544, longitude: 127.051 },
  { sido: '서울특별시', sigungu: '성동구', eupmyeondong: '성수2가1동', latitude: 37.543, longitude: 127.056 },
  { sido: '서울특별시', sigungu: '성동구', eupmyeondong: '성수2가3동', latitude: 37.547, longitude: 127.056 },
  { sido: '서울특별시', sigungu: '마포구', eupmyeondong: '서교동', latitude: 37.5555, longitude: 126.919 },
  { sido: '서울특별시', sigungu: '종로구', eupmyeondong: '삼청동', latitude: 37.585, longitude: 126.982 },
  { sido: '서울특별시', sigungu: '강남구', eupmyeondong: '신사동', latitude: 37.524, longitude: 127.023 },
];

const DONG_RADIUS_KM = 0.8;
const SIGUNGU_RADIUS_KM = 4;

function distanceKm(a: GeoPosition, b: GeoPosition): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function mockReverseGeocode(position: GeoPosition): PlaceRegion | null {
  let nearest: { center: (typeof DONG_CENTERS)[number]; km: number } | null = null;
  for (const center of DONG_CENTERS) {
    const km = distanceKm(position, center);
    if (!nearest || km < nearest.km) nearest = { center, km };
  }
  if (!nearest || nearest.km > SIGUNGU_RADIUS_KM) return null;
  const { sido, sigungu, eupmyeondong } = nearest.center;
  return { sido, sigungu, eupmyeondong: nearest.km <= DONG_RADIUS_KM ? eupmyeondong : null };
}
