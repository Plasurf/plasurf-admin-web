import { expect, type Page } from '@playwright/test';

export const MOCK_PASSWORD = 'plasurf admin 2026';

/** 경로로 들어가 로그인 화면에서 로그인하고 원래 경로로 돌아올 때까지 기다린다. */
export async function login(page: Page, path = '/', email = 'super@plasurf.test') {
  await page.goto(path);
  await page.getByLabel('이메일').fill(email);
  await page.getByLabel('비밀번호', { exact: true }).fill(MOCK_PASSWORD);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** 1×1 PNG. mock 변환(createImageBitmap)이 해독할 수 있는 실제 이미지 */
export const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
