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

test('로그인 전 재설정 요청은 같은 브라우저에서 1시간 10회가 지나면 대기 시간을 보여준다', async ({ page }) => {
  await page.goto('/password-reset');
  for (let i = 0; i < 10; i += 1) {
    await page.getByLabel('이메일').fill(`user${i}@plasurf.test`);
    await page.getByRole('button', { name: '재설정 링크 받기' }).click();
    await page.getByRole('button', { name: '다시 요청' }).click();
  }
  await page.reload();
  await page.getByLabel('이메일').fill('super@plasurf.test');
  await page.getByRole('button', { name: '재설정 링크 받기' }).click();

  await expect(page.getByText(/요청이 많아 잠시 제한되었습니다/)).toBeVisible();
  await expect(page.getByRole('button', { name: /후 다시 요청/ })).toBeDisabled();
});
