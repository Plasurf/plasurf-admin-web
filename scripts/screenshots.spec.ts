import { test, expect, type Page } from '@playwright/test';
import { login } from '../e2e/helpers';

/**
 * 예시 화면 캡처. 빈 localStorage(seed 상태)에서 시작하고 카카오 지도 키는 비운다.
 * 결과는 docs/images/에 덮어쓴다.
 */
const shot = (page: Page, name: string) => page.screenshot({ path: `docs/images/${name}.png` });

test('홈', async ({ page }) => {
  await login(page, '/', 'owner@plasurf.test');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await shot(page, 'home');
});

test('장소 편집', async ({ page }) => {
  await login(page, '/places');
  await page.getByRole('link', { name: '북촌 한옥 찻집' }).first().click();
  await expect(page.getByLabel('장소 소개')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await shot(page, 'place-editor');
});

test('신고 대상', async ({ page }) => {
  await login(page, '/reports');
  await page
    .getByRole('link', { name: /@daily\.deal/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/reports\/targets\//);
  await expect(page.getByText('연결된 신고').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await shot(page, 'report-target');
});

test('관리자 상세', async ({ page }) => {
  await login(page, '/admins', 'owner@plasurf.test');
  await page.getByText('invited@plasurf.test').first().click();
  await expect(page).toHaveURL(/\/admins\/.+/);
  await expect(page.getByText('역할 이력').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await shot(page, 'admin-detail');
});
