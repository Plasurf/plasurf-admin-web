import { downscaleToJpegDataUrl } from './mock/imageProcessing';
import { createMockBackend, type MockBackend } from './mock/mockBackend';
import { createMockClients } from './mock/mockClients';
import type { AdminClients } from './ports';

export const apiMode = import.meta.env.VITE_API_MODE ?? 'mock';

function safeLocalStorage(): Storage | null {
  try {
    const storage = window.localStorage;
    storage.getItem(STORAGE_PROBE);
    return storage;
  } catch {
    return null;
  }
}
const STORAGE_PROBE = 'plasurf-admin-probe';

/** mock 모드에서만 존재. 개발용 패널이 상태를 조작할 때 사용한다. */
export const mockBackend: MockBackend | null =
  apiMode === 'mock'
    ? createMockBackend({
        storage: safeLocalStorage(),
        latencyMs: 350,
        processImage: (file) => downscaleToJpegDataUrl(file),
        processingDelayMs: 900,
      })
    : null;

export function createClients(): AdminClients {
  if (mockBackend) return createMockClients(mockBackend);
  // API 계약이 확정되면 HTTP 구현을 추가한다.
  throw new Error(`지원하지 않는 VITE_API_MODE: ${apiMode}`);
}
