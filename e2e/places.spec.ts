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

test('사진: HEIC는 변환 안내, 애니메이션 PNG는 업로드 뒤 거절', async ({ page }) => {
  await login(page, '/places/10000000-0000-4000-8000-000000000002'); // 파운드 서울
  // IHDR 바로 뒤에 acTL 청크를 넣은 애니메이션 PNG
  const acTL = Buffer.concat([Buffer.from([0, 0, 0, 8]), Buffer.from('acTL'), Buffer.alloc(8), Buffer.alloc(4)]);
  const animated = Buffer.concat([TINY_PNG.subarray(0, 33), acTL, TINY_PNG.subarray(33)]);
  await page.locator('input[type=file]').setInputFiles([
    { name: 'photo.heic', mimeType: 'image/heic', buffer: Buffer.from('heic') },
    { name: 'moving.png', mimeType: 'image/png', buffer: animated },
  ]);
  await expect(page.getByText('HEIC 사진은 기기에서 JPEG·PNG·WebP로 변환한 뒤 올려 주세요.')).toBeVisible();
  await expect(page.getByText('moving.png')).toBeVisible();
  await expect(page.getByText('GIF·애니메이션 이미지는 제외합니다', { exact: false })).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByText('사진 (0/5)')).toBeVisible();
});

test('사진: 올리거나 변환 중인 사진은 취소할 수 있다', async ({ page }) => {
  await login(page, '/places/10000000-0000-4000-8000-000000000002'); // 파운드 서울
  await page.locator('input[type=file]').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: TINY_PNG }]);
  await page.getByRole('button', { name: 'a.png 업로드 취소' }).click();
  await expect(page.getByText('a.png')).toHaveCount(0);
  await page.waitForTimeout(2_000); // 변환(0.9초)이 끝나도 목록에 들어오지 않는다.
  await expect(page.getByText('사진 (0/5)')).toBeVisible();
  await expect(page.getByText('새 사진', { exact: true })).toHaveCount(0);
});

test('사진: 30초 안에 처리가 끝나지 않으면 실패로 버리지 않고 직접 다시 확인한다', async ({ page }) => {
  await page.clock.install();
  await login(page, '/places/10000000-0000-4000-8000-000000000002'); // 파운드 서울
  await page.getByRole('button', { name: 'Mock' }).click();
  await page.getByLabel('사진 처리 지연 (켜 두는 동안 처리가 끝나지 않음)').check();
  await page.keyboard.press('Escape');

  await page.locator('input[type=file]').setInputFiles([{ name: 'slow.png', mimeType: 'image/png', buffer: TINY_PNG }]);
  await expect(page.getByText('변환 중')).toBeVisible();
  await page.clock.fastForward('00:31');
  await expect(page.getByText('처리가 늦어지고 있습니다')).toBeVisible();
  // 저장을 막지 않는다(사진 올리는 중 표시가 사라짐).
  await expect(page.getByRole('button', { name: '사진 올리는 중…' })).toHaveCount(0);

  // 아직 처리 중이면 그대로 두고 알린다.
  await page.getByRole('button', { name: '상태 확인' }).click();
  await expect(page.getByText('slow.png: 아직 처리 중입니다', { exact: false })).toBeVisible();

  await page.getByRole('button', { name: 'Mock' }).click();
  await page.getByLabel('사진 처리 지연 (켜 두는 동안 처리가 끝나지 않음)').uncheck();
  await page.keyboard.press('Escape');
  await page.clock.fastForward('00:02');
  await page.getByRole('button', { name: '상태 확인' }).click();
  await expect(page.getByText('새 사진', { exact: true })).toHaveCount(1);
  await expect(page.getByText('처리가 늦어지고 있습니다')).toHaveCount(0);
});

test('검색칸은 주소의 검색어를 따르고, 필터를 바꾸면 입력한 검색어로 함께 찾는다', async ({ page }) => {
  await login(page, '/places?q=서울숲');
  // 새로 불러오면 mock이 초기화되므로 앱 안에서 주소만 바꾼다.
  await page.evaluate(() => {
    history.pushState(null, '', '/places?q=오후');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByLabel('검색어')).toHaveValue('오후');
  await page.goBack();
  await expect(page.getByLabel('검색어')).toHaveValue('서울숲');

  await page.getByLabel('검색어').fill('파운드');
  await page.getByRole('combobox', { name: '영업 상태' }).click();
  await page.getByRole('option', { name: '영업 중' }).click();
  await expect(page).toHaveURL(/q=%ED%8C%8C%EC%9A%B4%EB%93%9C/);
  await expect(page.getByRole('row').filter({ hasText: '파운드 서울' }).first()).toBeVisible();
});

test('대표 카테고리 필터로 장소를 거른다', async ({ page }) => {
  await login(page, '/places?category=culture');
  await expect(page.getByRole('row').filter({ hasText: '서울숲' }).first()).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: '오후의 여백' })).toHaveCount(0);
});

test('목록 주소는 도로명 → 지번 → 지역명 순으로 표시한다', async ({ page }) => {
  await login(page, '/places');
  await expect(page.getByRole('row').filter({ hasText: '북촌 한옥 찻집' })).toContainText('서울 종로구 삼청동 35-1');
  await expect(page.getByRole('row').filter({ hasText: '망원 한강 쉼터' })).toContainText('서울특별시 마포구');
});

test('장소 소개: 500자를 넘으면 막고, 고쳐 저장하거나 비워 지운다', async ({ page }) => {
  await login(page, '/places/10000000-0000-4000-8000-000000000015'); // 북촌 한옥 찻집
  const description = page.getByLabel('장소 소개');
  await expect(description).toHaveValue(/오래된 한옥을 고친 찻집/);

  await description.fill('가'.repeat(501));
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('소개는 500자 이하로 줄여 주세요.')).toBeVisible();

  await description.fill('마당이 보이는 찻집\n계절 차를 냅니다.');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('저장했습니다.')).toBeVisible();
  await page.reload();
  await expect(description).toHaveValue('마당이 보이는 찻집\n계절 차를 냅니다.');

  await description.fill('   ');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('저장했습니다.')).toBeVisible();
  await page.reload();
  await expect(description).toHaveValue('');
});
