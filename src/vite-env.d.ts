/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_ENV?: 'local' | 'development' | 'staging' | 'production';
  /** mock(기본): 브라우저 안의 가짜 서버, http: 같은 출처의 관리 API */
  readonly VITE_API_MODE?: 'mock' | 'http';
  /** 개발 서버가 /api를 넘길 관리 API 주소(http 모드). 기본 http://127.0.0.1:8081 */
  readonly VITE_API_PROXY_TARGET?: string;
  /** 카카오 지도 JavaScript 키. 없으면 좌표를 직접 입력한다. */
  readonly VITE_KAKAO_MAP_APP_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
