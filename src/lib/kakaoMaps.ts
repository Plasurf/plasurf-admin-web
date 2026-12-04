/**
 * 카카오 지도 SDK 로더. 회원 웹(plasurf-web/src/lib/kakao-maps.ts)과 같은 방식으로 불러온다.
 * 키가 없으면 지도 없이 좌표를 직접 입력한다.
 */
export interface KakaoLatLng {
  getLat(): number;
  getLng(): number;
}
export interface KakaoMap {
  setCenter(position: KakaoLatLng): void;
  panTo(position: KakaoLatLng): void;
  relayout(): void;
}
export interface KakaoMarker {
  setPosition(position: KakaoLatLng): void;
  setMap(map: KakaoMap | null): void;
}
export interface KakaoMaps {
  load(callback: () => void): void;
  Map: new (container: HTMLElement, options: { center: KakaoLatLng; level: number }) => KakaoMap;
  LatLng: new (latitude: number, longitude: number) => KakaoLatLng;
  Marker: new (options: { position: KakaoLatLng; map?: KakaoMap }) => KakaoMarker;
  event: {
    addListener(target: KakaoMap, name: 'click', callback: (event: { latLng: KakaoLatLng }) => void): void;
  };
}
declare global {
  interface Window {
    kakao?: { maps: KakaoMaps };
  }
}

export const kakaoMapAppKey = import.meta.env.VITE_KAKAO_MAP_APP_KEY ?? '';

let pending: Promise<KakaoMaps> | undefined;

export function loadKakaoMaps(): Promise<KakaoMaps> {
  if (typeof window.kakao?.maps?.Map === 'function') return Promise.resolve(window.kakao.maps);
  if (pending) return pending;
  if (!kakaoMapAppKey) return Promise.reject(new Error('카카오 지도 키가 설정되지 않았습니다.'));

  pending = new Promise<KakaoMaps>((resolve, reject) => {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(kakaoMapAppKey)}&autoload=false`;
    const timer = window.setTimeout(() => fail(), 15_000);
    function fail() {
      window.clearTimeout(timer);
      script.remove();
      reject(new Error('카카오 지도를 불러오지 못했습니다. 키와 등록한 사이트 도메인을 확인해 주세요.'));
    }
    script.onerror = fail;
    script.onload = () => {
      const maps = window.kakao?.maps;
      if (!maps?.load) return fail();
      maps.load(() => {
        window.clearTimeout(timer);
        if (typeof maps.Map === 'function') resolve(maps);
        else fail();
      });
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
