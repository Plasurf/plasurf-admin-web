import { expect, test } from '@playwright/test';

test('초대 링크를 열면 입력 전에 초대받은 이메일과 만료 시각을 보여준다', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Mock' }).click();
  await page.getByRole('link', { name: '링크 열기' }).first().click();

  await expect(page.getByRole('heading', { name: '관리자 초대 수락' })).toBeVisible();
  await expect(page.getByLabel('초대받은 이메일')).toHaveValue('invited@plasurf.test');
  await expect(page.getByText(/까지 사용할 수 있습니다/)).toBeVisible();
  await expect(page.getByLabel('새 비밀번호', { exact: true })).toBeVisible();
});

test('만료된 초대 링크는 입력 폼 없이 바로 안내한다', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Mock' }).click();
  await page.getByRole('button', { name: '만료시키기' }).first().click();
  await page.getByRole('link', { name: '링크 열기' }).first().click();

  await expect(page.getByText('사용할 수 없는 초대 링크입니다')).toBeVisible();
  await expect(page.getByLabel('새 비밀번호', { exact: true })).toHaveCount(0);
});
