import { expect, test } from '@playwright/test';

test('waits for the connection and reloads a failed page on retry', async ({
  page,
  context,
}) => {
  await page.goto('/e2e-recovery');
  await context.addCookies([
    { name: 'e2e-fail-render', value: '1', url: page.url() },
  ]);
  await page.reload();

  const alert = page.getByRole('main').getByRole('alert');
  const retry = alert.getByRole('button', { name: 'Повторить' });
  await expect(
    alert.getByRole('heading', { name: 'Что-то пошло не так' }),
  ).toBeVisible();

  await context.setOffline(true);
  await expect(
    alert.getByRole('heading', { name: 'Нет подключения к интернету' }),
  ).toBeVisible();
  await expect(retry).toBeDisabled();

  await context.clearCookies({ name: 'e2e-fail-render' });
  await context.setOffline(false);
  await expect(retry).toBeEnabled();
  await retry.click();

  await expect(
    page.getByRole('heading', { name: 'Страница восстановлена' }),
  ).toBeVisible();
  await expect(alert).toBeHidden();
  await expect(page).toHaveURL('/e2e-recovery');
});
