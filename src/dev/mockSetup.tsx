import { processMockImage } from '../clients/mock/imageProcessing';
import { createMockBackend } from '../clients/mock/mockBackend';
import { createMockClients } from '../clients/mock/mockClients';
import type { ClientSetup } from '../clients';
import { MockScenarioPanel } from './MockScenarioPanel';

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

/** mock 모드: 브라우저 안의 가짜 서버와 상태를 조작하는 개발 패널 */
export function setupMock(): ClientSetup {
  const backend = createMockBackend({
    storage: safeLocalStorage(),
    latencyMs: 350,
    processImage: (file) => processMockImage(file),
    processingDelayMs: 900,
  });
  return {
    clients: createMockClients(backend),
    DevPanel: () => <MockScenarioPanel backend={backend} />,
  };
}
