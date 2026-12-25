import { expect, test } from '@playwright/test';

test('초대 링크를 열면 입력 전에 초대받은 이메일과 만료 시각을 보여준다', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Mock' }).click();
  await page.getByRole('link', { name: '링크 열기' }).first().click();

  await expect(page.getByRole('heading', { name: '관리자 초대 수락' })).toBeVisible();
  await expect(page.getByLabel('초대받은 이메일')).toHaveValue('invited@plasurf.test');
  await expect(page.getByText(/까지 사용할 수 있습니다/)).toBeVisible();
  await expect(page.getByLabel('새 비밀번호', { exact: true })).toBeVisible();
  // 토큰은 프래그먼트로 받고, 읽은 뒤 주소에서 지운다.
  await expect(page).toHaveURL(/\/invitation$/);
});

test('이미 발급한 쿼리 형식(?token=) 링크도 읽는다', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Mock' }).click();
  const href = await page.getByRole('link', { name: '링크 열기' }).first().getAttribute('href');
  expect(href).toMatch(/^\/invitation#token=/);
  // mock 상태는 새로고침하면 처음으로 돌아가므로 앱 안에서 주소만 바꿔 연다.
  await page.evaluate(
    (url) => {
      window.history.pushState({}, '', url);
      window.dispatchEvent(new PopStateEvent('popstate'));
    },
    href!.replace('#token=', '?token='),
  );

  await expect(page.getByLabel('초대받은 이메일')).toHaveValue('invited@plasurf.test');
  await expect(page).toHaveURL(/\/invitation$/);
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

test('링크 화면은 외부 요청에 Referer를 보내지 않고, 다른 화면에서는 출처만 보낸다', async ({ page }) => {
  const referers: (string | undefined)[] = [];
  await page.route('https://referrer-check.test/**', async (route) => {
    referers.push(route.request().headers()['referer']);
    await route.fulfill({ status: 204 });
  });
  const probe = () =>
    page.evaluate(async () => {
      await fetch('https://referrer-check.test/probe', { mode: 'no-cors' }).catch(() => undefined);
    });

  await page.goto('/login');
  await probe();
  await page.getByRole('button', { name: 'Mock' }).click();
  await page.getByRole('link', { name: '링크 열기' }).first().click();
  await expect(page.getByRole('heading', { name: '관리자 초대 수락' })).toBeVisible();
  await probe();
  // 링크 화면을 떠나면 원래 정책(strict-origin)으로 돌아온다.
  await page.evaluate(() => {
    window.history.pushState({}, '', '/login');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByLabel('이메일')).toBeVisible();
  await probe();

  expect(referers).toEqual([expect.stringMatching(/^http:\/\/127\.0\.0\.1:\d+\/$/), undefined, expect.any(String)]);
  expect(referers[2]).toBe(referers[0]);
});
