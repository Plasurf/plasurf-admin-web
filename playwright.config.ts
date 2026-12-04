import { defineConfig, devices } from '@playwright/test';

/**
 * 관리자 콘솔 E2E. mock 모드 빌드를 따로 띄우고 테스트마다 새 브라우저 컨텍스트(빈 localStorage)로 시작한다.
 * Playwright 전용 Chromium을 내려받지 않도록 설치된 Google Chrome을 쓴다.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 2,
  retries: 0,
  reporter: 'list',
  timeout: 30_000,
  use: {
    baseURL: 'http://127.0.0.1:5180',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chrome',
      use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 1000 } },
    },
  ],
  webServer: {
    // 빌드 결과를 띄운다. 개발 서버(5174)와 동시에 돌릴 수 있고 배포 번들과 같은 코드를 시험한다.
    command:
      'pnpm exec vite build --outDir .e2e-dist --emptyOutDir && pnpm exec vite preview --outDir .e2e-dist --host 127.0.0.1 --port 5180 --strictPort',
    url: 'http://127.0.0.1:5180',
    reuseExistingServer: false,
    timeout: 120_000,
    // 외부 지도 SDK 없이 돌린다(.env.local보다 우선).
    env: { VITE_KAKAO_MAP_APP_KEY: '' },
  },
});
