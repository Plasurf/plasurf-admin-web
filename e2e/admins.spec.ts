import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('SUPERADMIN에게 OWNER 계정의 역할은 잠겨 있다', async ({ page }) => {
  await login(page, '/admins');
  await page.getByRole('row').filter({ hasText: 'owner@plasurf.test' }).click();
  await expect(page).toHaveURL(/\/admins\/[\w-]+$/);
  await expect(page.getByRole('button', { name: /역할 해제/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '역할' })).toHaveCount(0);
});

test('초대하면 상세로 이동하고, 메일 발송 접수가 확인되면 링크가 활성화된다', async ({ page }) => {
  await login(page, '/admins');
  await page.getByRole('button', { name: '관리자 초대' }).click();
  await page.getByLabel('이메일').fill('QA.Tester@Plasurf.test');
  await page.getByRole('button', { name: '초대 메일 보내기' }).click();

  await expect(page).toHaveURL(/\/admins\/[\w-]+$/);
  await expect(page.getByText('관리자 상세에서 초대 메일 발송 상태를 확인할 수 있습니다.')).toBeVisible();
  await expect(page.getByRole('heading', { name: /qa\.tester@plasurf\.test/ })).toBeVisible();
  // 링크는 발송 접수가 확인된 뒤에 활성화된다.
  await expect(page.getByText('메일 접수 대기')).toBeVisible();
  await expect(page.getByText(/메일 발송 접수를 확인하는 중/)).toBeVisible();
  await expect(page.getByText('재발급 필요')).toHaveCount(0);
  await expect(page.getByText('메일 발송 접수됨')).toBeVisible({ timeout: 8_000 });
  await expect(page.getByText(/발급 · .* 만료/)).toBeVisible();
});

test('OWNER는 자신의 SUPERADMIN을 태그로 해제하고 다시 추가한다', async ({ page }) => {
  await login(page, '/admins', 'owner@plasurf.test');
  await page.getByRole('row').filter({ hasText: 'owner@plasurf.test' }).click();
  const placesNav = page.getByRole('navigation').getByRole('link', { name: '장소', exact: true });
  await expect(placesNav).toBeVisible();

  await page.getByRole('button', { name: 'SUPERADMIN 역할 해제' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '해제' }).click();
  await expect(placesNav).toHaveCount(0);

  await page.getByRole('button', { name: '역할' }).click();
  await page.getByRole('menuitem', { name: /SUPERADMIN/ }).click();
  await expect(placesNav).toBeVisible();
});

test('역할 이력: 해제와 재부여가 누가 언제 했는지와 함께 쌓인다', async ({ page }) => {
  await login(page, '/admins', 'owner@plasurf.test');
  await page.getByRole('row').filter({ hasText: 'super@plasurf.test' }).click();

  // seed: 한 번 해제됐다가 재부여된 이력
  await expect(page.getByText('SUPERADMIN 해제')).toHaveCount(1);
  await expect(page.getByText('현재 보유')).toHaveCount(1);

  await page.getByRole('button', { name: 'SUPERADMIN 역할 해제' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '해제' }).click();
  await expect(page.getByText('SUPERADMIN 해제')).toHaveCount(2);
  await expect(page.getByText('현재 보유')).toHaveCount(0);

  await page.getByRole('button', { name: '역할' }).click();
  await page.getByRole('menuitem', { name: /SUPERADMIN/ }).click();
  await expect(page.getByText('현재 보유')).toHaveCount(1);
  await expect(page.getByText(/owner@plasurf\.test$/).first()).toBeVisible();
});

test('이미 등록된 이메일로 초대하면 기존 계정을 안내하고 바로 열 수 있다', async ({ page }) => {
  await login(page, '/admins');
  await page.getByRole('button', { name: '관리자 초대' }).click();
  await page.getByLabel('이메일').fill('Invited@Plasurf.test');
  await page.getByRole('button', { name: '초대 메일 보내기' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('이미 등록된 관리자입니다')).toBeVisible();
  await expect(dialog.getByText('invited@plasurf.test')).toBeVisible();
  await dialog.getByRole('button', { name: '계정 보기' }).click();

  await expect(page).toHaveURL(/\/admins\/[\w-]+$/);
  await expect(page.getByRole('heading', { name: /invited@plasurf\.test/ })).toBeVisible();
});

test('초대 결과를 확인하지 못하면 입력을 보존하고 다시 확인할 수 있다', async ({ page }) => {
  await login(page, '/admins');
  await page.getByRole('button', { name: '관리자 초대' }).click();
  const dialog = page.getByRole('dialog', { name: '관리자 초대' });
  await dialog.getByLabel('이메일').fill('Retry.Me@Plasurf.test');

  // 초대와 이메일 확인이 모두 503이 되도록 장애를 켠다. 패널은 초대 창 아래에 열려 있어 클릭 이벤트를 직접 보낸다.
  await page.getByRole('button', { name: 'Mock' }).dispatchEvent('click');
  await page.getByText('모든 요청 503').dispatchEvent('click');

  await dialog.getByRole('button', { name: '초대 메일 보내기' }).click();
  await expect(dialog.getByText('초대 결과를 확인하지 못했습니다.', { exact: false })).toBeVisible();
  await expect(dialog.getByLabel('이메일')).toHaveValue('Retry.Me@Plasurf.test');

  // 장애가 풀린 뒤 다시 확인하면 계정이 없다고 안내하고, 초대를 자동으로 다시 보내지 않는다.
  await page.getByText('정상', { exact: true }).dispatchEvent('click');
  await dialog.getByRole('button', { name: '다시 확인' }).click();
  await expect(dialog.getByText('초대가 만들어지지 않았습니다. 다시 보낼 수 있습니다.')).toBeVisible();
  await expect(dialog.getByLabel('이메일')).toHaveValue('Retry.Me@Plasurf.test');
});
