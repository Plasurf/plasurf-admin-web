import type { ComponentType } from 'react';
import type { AdminClients } from './ports';

/** mock: 브라우저 안의 가짜 서버, http: 같은 출처의 관리 API(/api/v1) */
export const apiMode = import.meta.env.VITE_API_MODE ?? 'mock';

/** 관리 API 기본 주소. 관리자 웹과 같은 출처에서 제공된다(design/api/README.md#기본-주소와-인증). */
export const API_BASE_PATH = '/api/v1';

export interface ClientSetup {
  clients: AdminClients;
  /** mock 모드의 개발 패널. http 모드는 없다. */
  DevPanel: ComponentType | null;
}

/**
 * 모드에 맞는 클라이언트를 만든다. 조건을 import.meta.env로 직접 비교해야 빌드 때 상수로 바뀌어,
 * http 빌드에서는 mock 코드(가짜 서버·시드·개발 패널)가 번들에서 빠진다.
 */
export async function loadClients(): Promise<ClientSetup> {
  if (import.meta.env.VITE_API_MODE === 'http') {
    const { createHttpClients } = await import('./http/httpClients');
    return { clients: createHttpClients(API_BASE_PATH), DevPanel: null };
  }
  if ((import.meta.env.VITE_API_MODE ?? 'mock') === 'mock') {
    const { setupMock } = await import('../dev/mockSetup');
    return setupMock();
  }
  throw new Error(`지원하지 않는 VITE_API_MODE: ${String(import.meta.env.VITE_API_MODE)}`);
}
