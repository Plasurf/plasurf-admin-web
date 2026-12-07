import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('파기가 임박한 신고 대상은 목록에서 D-n으로 알리고, 신고 내용에 보관 기한을 보여준다', async ({ page }) => {
  await login(page, '/reports');
  const row = page.getByRole('row').filter({ hasText: '오브젝트 룸의 게시글' });
  await expect(row).toContainText('D-4');

  await row.click();
  await page.getByText('신고 내용 보기').first().click();
  await expect(page.getByText('보관 기한', { exact: true })).toBeVisible();
  await expect(page.getByText(/D-\d+ · .* 파기/).first()).toBeVisible();
});

test('적용 중인 제한의 근거 신고는 제한이 끝날 때까지 보관한다', async ({ page }) => {
  await login(page, '/reports');
  await page.getByRole('link', { name: /@daily\.deal/ }).click();
  await expect(page.getByText('제한 종료 시 결정').first()).toBeVisible();
});
