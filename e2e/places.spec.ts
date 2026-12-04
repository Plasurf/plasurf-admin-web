import { expect, test } from '@playwright/test';
import { TINY_PNG, login } from './helpers';

test('사진: 업로드 → 처리 완료 → 출처 입력 → 저장 후 유지, GIF는 거절', async ({ page }) => {
  await login(page, '/places/10000000-0000-4000-8000-000000000002'); // 파운드 서울
  await expect(page.getByText('사진 (0/5)')).toBeVisible();

  await page.locator('input[type=file]').setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: TINY_PNG },
    { name: 'b.png', mimeType: 'image/png', buffer: TINY_PNG },
    { name: 'c.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') },
  ]);
  await expect(page.getByText('c.gif')).toBeVisible();
  await expect(page.getByText('GIF·애니메이션 이미지는 제외합니다', { exact: false })).toBeVisible();
  await expect(page.getByText('새 사진', { exact: true })).toHaveCount(2, { timeout: 10_000 });
  await expect(page.getByText('사진 (2/5)')).toBeVisible();

  await page.getByLabel('사진 1 출처').fill('운영팀 촬영');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('저장했습니다.')).toBeVisible();

  await page.reload();
  await expect(page.getByText('사진 (2/5)')).toBeVisible();
  await expect(page.getByText('출처: 운영팀 촬영')).toBeVisible();
  await expect(page.getByText('대표', { exact: true })).toBeVisible();
});

test('대표 카테고리 필터로 장소를 거른다', async ({ page }) => {
  await login(page, '/places?category=park');
  await expect(page.getByRole('row').filter({ hasText: '서울숲' }).first()).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: '오후의 여백' })).toHaveCount(0);
});
