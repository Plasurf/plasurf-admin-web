import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('대표로 쓰는 장소가 있는 카테고리 비활성화는 409로 막히고, 해당 장소 목록으로 안내한다', async ({ page }) => {
  await login(page, '/taxonomy/categories');
  await page.getByRole('row').filter({ hasText: 'cafe' }).getByRole('button', { name: '수정' }).click();
  await page.getByRole('switch').click();
  await page.getByRole('button', { name: '저장', exact: true }).click();

  await expect(page.getByText('대표 카테고리로 쓰는 장소가 있습니다')).toBeVisible();
  await page.getByRole('link', { name: '대표로 쓰는 장소 보기' }).click();
  await expect(page).toHaveURL(/\/places\?category=cafe/);
  await expect(page.getByRole('row').filter({ hasText: '오후의 여백' })).toBeVisible();
});
