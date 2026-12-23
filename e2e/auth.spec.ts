import { expect, test } from '@playwright/test';

test('registers, restores a session, signs out and signs in again', async ({
  page,
}) => {
  let registered = false;
  let signedIn = false;
  const username = 'fan_77';
  const password = 'secure-pass';
  const user = {
    id: 'auth-user',
    name: username,
    username,
    email: 'account@accounts.invalid',
    emailVerified: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const session = {
    id: 'auth-session',
    userId: user.id,
    token: 'test-token',
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await page.route('**/api/auth/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const body = route.request().postDataJSON() as {
      username?: string;
      password?: string;
    } | null;
    if (path.endsWith('/get-session')) {
      await route.fulfill({ json: signedIn ? { user, session } : null });
    } else if (path.endsWith('/is-username-available')) {
      await route.fulfill({ json: { available: body?.username !== 'taken' } });
    } else if (path.endsWith('/sign-up/username')) {
      expect(body).toEqual({ username, password });
      registered = true;
      signedIn = true;
      await route.fulfill({ json: { user, token: session.token } });
    } else if (path.endsWith('/sign-in/username')) {
      if (registered && body?.username === username && body?.password === password) {
        signedIn = true;
        await route.fulfill({ json: { user, token: session.token } });
      } else {
        await route.fulfill({
          status: 401,
          json: { code: 'INVALID_USERNAME_OR_PASSWORD' },
        });
      }
    } else if (path.endsWith('/sign-out')) {
      signedIn = false;
      await route.fulfill({ json: { success: true } });
    } else {
      await route.fulfill({ status: 404 });
    }
  });

  await page.goto('/profile');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Войти', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Регистрация' }).click();
  await expect(
    dialog.getByText('Восстановить пароль нельзя — сохраните его.'),
  ).toBeVisible();

  const nick = dialog.getByLabel('Никнейм');
  await nick.fill('taken');
  await expect(dialog.getByText('Этот никнейм уже занят.')).toBeVisible();
  await nick.fill(username);
  await expect(dialog.getByText('Никнейм свободен.')).toBeVisible();
  const pass = dialog.getByLabel('Пароль', { exact: true });
  const repeat = dialog.getByLabel('Повторите пароль');
  await pass.fill(password);
  await repeat.fill('wrong-pass');
  await expect(dialog.getByText('Пароли не совпадают.')).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Создать аккаунт' }),
  ).toBeDisabled();
  await dialog.getByRole('button', { name: 'Показать пароль' }).click();
  await expect(pass).toHaveAttribute('type', 'text');
  await repeat.fill(password);
  await dialog.getByRole('button', { name: 'Создать аккаунт' }).click();
  await expect(dialog).toBeHidden();
  await expect(main.getByText(username, { exact: true })).toBeVisible();

  await page.reload();
  await expect(main.getByText(username, { exact: true })).toBeVisible();
  await main.getByRole('button', { name: 'Выйти' }).click();
  await expect(main.getByText('Гостевой режим')).toBeVisible();

  await main.getByRole('button', { name: 'Войти', exact: true }).click();
  await dialog.getByLabel('Никнейм').fill(username);
  await dialog.getByLabel('Пароль', { exact: true }).fill('wrong-pass');
  await dialog.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Неверный никнейм или пароль.');
  await dialog.getByLabel('Пароль', { exact: true }).fill(password);
  await dialog.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(main.getByText(username, { exact: true })).toBeVisible();
});

test('shows the server rate limit and returns focus on close at 320px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.route('**/api/auth/**', async (route) => {
    if (route.request().url().includes('/get-session')) {
      await route.fulfill({ json: null });
    } else {
      await route.fulfill({
        status: 429,
        headers: { 'X-Retry-After': '42' },
        json: { code: 'RATE_LIMITED' },
      });
    }
  });
  await page.goto('/');
  const trigger = page
    .getByRole('navigation', { name: 'Разделы' })
    .getByRole('button', { name: 'Войти' });
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Войти в аккаунт' }),
  ).toBeFocused();
  await dialog.getByLabel('Никнейм').fill('fan_77');
  await dialog.getByLabel('Пароль', { exact: true }).fill('secure-pass');
  await dialog.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'Слишком много попыток. Попробуйте через 42 сек.',
  );
  expect(
    await dialog.evaluate((element) => element.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await dialog.getByRole('button', { name: 'Закрыть' }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});
