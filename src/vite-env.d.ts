/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_ENV?: 'local' | 'development' | 'staging' | 'production';
  readonly VITE_API_MODE?: 'mock';
  /** 카카오 지도 JavaScript 키. 없으면 좌표를 직접 입력한다. */
  readonly VITE_KAKAO_MAP_APP_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
