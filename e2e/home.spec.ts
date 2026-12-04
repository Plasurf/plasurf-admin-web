import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('SUPERADMIN 홈: 운영 요약 숫자와 최근 신고 대상, 누르면 해당 목록으로 간다', async ({ page }) => {
  await login(page, '/');
  // seed: 신고 대상 7곳 중 1곳 제한 중, 휴업 장소 1곳
  await expect(page.getByTestId('stat-제한 없는 신고 대상')).toHaveText('6');
  await expect(page.getByTestId('stat-적용 중인 제한')).toHaveText('1');
  await expect(page.getByTestId('stat-휴업 장소')).toHaveText('1');
  await expect(page.getByTestId('stat-확인할 초대')).toHaveText('0');
  await expect(page.getByText('최근 신고 대상')).toBeVisible();

  await page.getByRole('link', { name: '휴업 장소 보기' }).click();
  await expect(page).toHaveURL(/\/places\?status=temporarilyClosed/);
  await expect(page.getByRole('row').filter({ hasText: '뚝섬 피크닉 마당' })).toBeVisible();
});

test('OWNER만 가진 관리자 홈에는 신고·장소 요약이 없다', async ({ page }) => {
  await login(page, '/admins', 'owner@plasurf.test');
  await page.getByRole('row').filter({ hasText: 'owner@plasurf.test' }).click();
  await page.getByRole('button', { name: 'SUPERADMIN 역할 해제' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '해제' }).click();

  await page.getByRole('link', { name: 'Plasurf Admin' }).click();
  await expect(page.getByText('OWNER 역할만 가지고 있습니다')).toBeVisible();
  await expect(page.getByTestId('stat-확인할 초대')).toBeVisible();
  await expect(page.getByTestId('stat-제한 없는 신고 대상')).toHaveCount(0);
});
