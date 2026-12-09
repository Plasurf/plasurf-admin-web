import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** README·docs의 예시 화면을 seed 상태에서 다시 찍는다. `pnpm screenshots` */
export default defineConfig({
  ...base,
  testDir: './scripts',
  testMatch: 'screenshots.spec.ts',
  fullyParallel: false,
  workers: 1,
  projects: [
    {
      name: 'chrome',
      use: {
        channel: 'chrome',
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 2,
        locale: 'ko-KR',
        timezoneId: 'Asia/Seoul',
      },
    },
  ],
});
