import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('대상별 신고 → 신고 내용 → 대상 → 조치 작성(신고 자동 연결) → 제한 → 해제', async ({ page }) => {
  await login(page, '/reports');

  // 대상별 신고: 사칭 프로필 행을 펼쳐 신고를 고른다.
  await page.getByRole('row').filter({ hasText: '@plasurf.official' }).click();
  await page.getByText('신고 내용 보기').first().click();

  // 신고 내용
  await expect(page.getByRole('heading', { name: '신고 내용' })).toBeVisible();
  await expect(page.getByText('사칭', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('이벤트 당첨 안내는 DM으로').first()).toBeVisible();

  // 신고 대상 카드 → 대상 화면(연결된 신고)
  await page.getByRole('link', { name: /연결된 신고 보기/ }).click();
  await expect(page).toHaveURL(/\/reports\/targets\/profile\//);
  await expect(page.getByText('연결된 신고 (3)')).toBeVisible();

  // 신고 하나를 열고 그 신고로 조치 작성
  await page.getByRole('row').filter({ hasText: '사칭' }).first().click();
  const reportId = page.url().split('/').pop()!;
  await page.getByRole('link', { name: '이 신고로 조치 작성' }).click();
  await expect(page).toHaveURL(new RegExp(`reportIds=${reportId}`));
  await expect(page.getByRole('heading', { name: '노출 제한', exact: true })).toBeVisible();
  await expect(page.getByText('이 신고에서 시작')).toBeVisible();
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1);

  await page.getByPlaceholder(/외부 쿠폰 링크/).fill('공식 계정을 사칭해 DM으로 당첨 안내를 보냄');
  await page.getByRole('button', { name: '노출 제한 기록' }).click();

  // 대상 화면으로 돌아와 제한 상태와 이력을 확인
  await expect(page).toHaveURL(/\/reports\/targets\/profile\//);
  await expect(page.getByText('노출 제한 중').first()).toBeVisible();
  await expect(page.getByText('공식 계정을 사칭해 DM으로 당첨 안내를 보냄')).toBeVisible();

  // 적용 중인 제한 목록에 나온다.
  await page.getByRole('link', { name: '신고 목록' }).click();
  await page.getByRole('tab', { name: '적용 중인 제한' }).click();
  await page.getByRole('row').filter({ hasText: '@plasurf.official' }).click();

  // 해제
  await page.getByRole('link', { name: '제한 해제 작성' }).click();
  await expect(page.getByRole('heading', { name: '노출 제한 해제' })).toBeVisible();
  await page.getByPlaceholder(/재검토 결과/).fill('본인 확인 후 계정명 변경 약속');
  await page.getByRole('button', { name: '제한 해제 기록' }).click();
  await expect(page.getByText('제한 없음').first()).toBeVisible();
});

test('같은 계정의 여러 프로필 신고는 고유 신고 계정에 한 번만 센다', async ({ page }) => {
  await login(page, '/reports');
  const row = page.getByRole('row').filter({ hasText: '@daily.deal' });
  await expect(row).toContainText('4건');
  await expect(row).toContainText('고유 신고 계정 3');
  await expect(row).toContainText('노출 제한 중');
});

test('프로필 대상 화면에 그 프로필이 쓴 콘텐츠의 신고가 함께 나온다', async ({ page }) => {
  await login(page, '/reports');
  await page.getByRole('link', { name: /@daily\.deal/ }).click();
  await expect(page.getByText(/이 프로필이 작성한 콘텐츠의 신고 \(3\)/)).toBeVisible();
});

test('대상 화면을 주소로 바로 열면 제목은 가장 최근 신고 당시 내용 기준이고, 현재 상태·작성자는 보이지 않는다', async ({
  page,
}) => {
  await login(page, '/reports/targets/profile/30000000-0000-4000-8000-000000000006'); // daily.deal
  await expect(page.getByRole('heading', { name: /@daily\.deal/ })).toBeVisible();
  await expect(page.getByText('제목은 가장 최근 신고 당시 내용 기준입니다.')).toBeVisible();
  await expect(page.getByText('적용 중', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/현재 버전|게시 중 · v/)).toHaveCount(0);
});

test('목록에서 들어가면 조회 시점의 미리보기로 제목을 보여준다', async ({ page }) => {
  await login(page, '/reports');
  await page.getByRole('link', { name: '@daily.deal · 오늘의특가' }).click();
  await expect(page.getByRole('heading', { name: /@daily\.deal · 오늘의특가/ })).toBeVisible();
  await expect(page.getByText('제목은 가장 최근 신고 당시 내용 기준입니다.')).toHaveCount(0);
});

test('신고 증빙 사진은 열람 경로를 따라가 이미지로 보인다', async ({ page }) => {
  await login(page, '/reports/targets/review/32000000-0000-4000-8000-000000000002');
  const photos = page.getByRole('img', { name: /증빙 사진 \d/ });
  await expect(photos).toHaveCount(2);
  for (const photo of await photos.all()) {
    await expect(photo).toHaveJSProperty('complete', true);
    expect(await photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
});
