import { expect, test } from '@playwright/test';
import { MOCK_PASSWORD, login } from './helpers';

test('로그인 전에는 로그인 화면으로 보내고, 로그인하면 원래 경로로 돌아온다', async ({ page }) => {
  await page.goto('/places');
  await expect(page).toHaveURL(/\/login\?next=%2Fplaces/);

  await page.getByLabel('이메일').fill('super@plasurf.test');
  await page.getByLabel('비밀번호', { exact: true }).fill('wrong password!!');
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page.getByRole('alert')).toContainText('이메일 또는 비밀번호가 올바르지 않습니다');

  await page.getByLabel('비밀번호', { exact: true }).fill(MOCK_PASSWORD);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page).toHaveURL(/\/places$/);
  await expect(page.getByRole('heading', { name: '장소', exact: true })).toBeVisible();
});

test('로그아웃하면 안내 없이 로그인 화면으로 간다', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('이메일').fill('owner@plasurf.test');
  await page.getByLabel('비밀번호', { exact: true }).fill(MOCK_PASSWORD);
  await page.getByRole('button', { name: '로그인' }).click();
  await page.getByRole('button', { name: 'owner@plasurf.test' }).click();
  await page.getByRole('menuitem', { name: '로그아웃' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('Mock 데이터 초기화는 만료 안내 없이 로그인 화면으로 보낸다', async ({ page }) => {
  await login(page, '/places');
  await page.getByRole('button', { name: 'Mock' }).click();
  await page.getByRole('button', { name: 'Mock 데이터 초기화' }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText('세션이 만료되었습니다')).toHaveCount(0);
});
