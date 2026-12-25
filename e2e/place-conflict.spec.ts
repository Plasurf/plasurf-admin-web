import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('동시 수정 충돌: 입력은 보존하고, 둘 다 바꾼 항목만 골라 다시 저장한다', async ({ page }) => {
  await login(page, '/places/10000000-0000-4000-8000-000000000002'); // 파운드 서울
  await page.getByRole('textbox', { name: '장소 이름' }).fill('파운드 서울 성수점');
  await page.getByRole('textbox', { name: '상세 위치' }).fill('2층 창가');

  // 다른 관리자가 이름·상세 위치·레이블을 먼저 고쳤다.
  await page.getByRole('button', { name: 'Mock' }).click();
  await page.getByRole('button', { name: '다른 관리자가 이 장소를 수정' }).click();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: '저장', exact: true }).click();
  const panel = page.getByTestId('place-conflict');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('최신 값으로 반영: 레이블');
  await expect(panel).toContainText('둘 다 바꾼 항목 (2)');
  // 입력한 값은 그대로 있다.
  await expect(page.getByRole('textbox', { name: '장소 이름' })).toHaveValue('파운드 서울 성수점');

  await panel.getByRole('radiogroup', { name: '장소 이름' }).getByRole('radio', { name: /내 값/ }).check();
  await panel
    .getByRole('radiogroup', { name: '상세 위치' })
    .getByRole('radio', { name: /최신 값/ })
    .check();
  await panel.getByRole('button', { name: '선택한 값으로 반영' }).click();
  await expect(panel).toHaveCount(0);

  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('저장했습니다.')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('textbox', { name: '장소 이름' })).toHaveValue('파운드 서울 성수점');
  await expect(page.getByRole('textbox', { name: '상세 위치' })).toHaveValue('다른 관리자가 고친 상세 위치');
  await expect(page.getByText('주차 가능').first()).toBeVisible();
});

test('동시 수정 충돌: 내 변경을 버리고 최신 정보로 맞출 수 있다', async ({ page }) => {
  await login(page, '/places/10000000-0000-4000-8000-000000000002');
  await page.getByRole('textbox', { name: '장소 이름' }).fill('잠깐 바꾼 이름');
  await page.getByRole('button', { name: 'Mock' }).click();
  await page.getByRole('button', { name: '다른 관리자가 이 장소를 수정' }).click();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: '저장', exact: true }).click();
  await page.getByRole('button', { name: '내 변경 버리고 최신 정보로' }).click();
  await expect(page.getByRole('textbox', { name: '장소 이름' })).toHaveValue('파운드 서울 (본점)');
  await expect(page.getByRole('button', { name: '저장', exact: true })).toBeDisabled();
});

test('동시 수정 충돌: 창 포커스로 장소를 다시 읽어도 편집 기준은 그대로라 충돌을 알아챈다', async ({ page }) => {
  await login(page, '/places/10000000-0000-4000-8000-000000000002');
  await page.getByRole('textbox', { name: '장소 이름' }).fill('파운드 서울 성수점');
  await page.getByRole('button', { name: 'Mock' }).click();
  await page.getByRole('button', { name: '다른 관리자가 이 장소를 수정' }).click();
  await page.keyboard.press('Escape');

  // 다른 창에 갔다 돌아온 것처럼 포커스 재조회를 일으키고, mock 응답 지연(350ms)보다 길게 기다린다.
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(800);

  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByTestId('place-conflict')).toBeVisible();
  await expect(page.getByRole('textbox', { name: '장소 이름' })).toHaveValue('파운드 서울 성수점');
});
