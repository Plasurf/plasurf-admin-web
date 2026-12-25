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

test('레이블은 타입을 골라야 등록되고, 설명과 타입을 목록에 보여준다', async ({ page }) => {
  await login(page, '/taxonomy/labels');
  await page.getByRole('button', { name: '레이블 추가' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('코드').fill('late_night');
  await dialog.getByLabel('이름').fill('심야 영업');
  await dialog.getByRole('button', { name: '저장', exact: true }).click();
  await expect(dialog.getByText('타입을 골라 주세요.')).toBeVisible();

  await dialog.getByRole('combobox', { name: '타입' }).click();
  await page.getByRole('option', { name: '이용 조건' }).click();
  await dialog.getByLabel('설명').fill('자정 이후에도 영업하는 곳');
  await dialog.getByRole('button', { name: '저장', exact: true }).click();

  const row = page.getByRole('row').filter({ hasText: 'late_night' });
  await expect(row).toContainText('이용 조건');
  await expect(row).toContainText('자정 이후에도 영업하는 곳');
});
