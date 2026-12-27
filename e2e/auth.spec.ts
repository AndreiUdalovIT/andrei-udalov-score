import { expect, test } from '@playwright/test';

test('registers, changes the nickname and signs in again', async ({ page }) => {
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
    } else if (path.endsWith('/update-user')) {
      expect(signedIn).toBe(true);
      expect(route.request().headers()['x-profile-account']).toBe(user.id);
      if (body?.username === 'taken') {
        await route.fulfill({
          status: 400,
          json: { code: 'USERNAME_IS_ALREADY_TAKEN' },
        });
      } else {
        expect(body).toEqual({ username: 'New_Fan_77' });
        user.username = 'new_fan_77';
        user.name = 'New_Fan_77';
        await route.fulfill({ json: { status: true } });
      }
    } else if (path.endsWith('/sign-in/username')) {
      if (
        registered &&
        body?.username === user.username &&
        body?.password === password
      ) {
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
  const settings = main.getByRole('region', { name: 'Аккаунт' });
  await expect(settings).toHaveCount(0);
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

  await settings.getByRole('button', { name: 'Изменить никнейм' }).click();
  const nickname = settings.getByLabel('Новый никнейм');
  await expect(nickname).toBeFocused();
  await nickname.fill('taken');
  await settings.getByRole('button', { name: 'Сохранить' }).click();
  await expect(settings.getByRole('alert')).toHaveText('Этот никнейм уже занят.');
  await nickname.fill('New_Fan_77');
  await settings.getByRole('button', { name: 'Сохранить' }).click();
  await expect(settings.getByRole('status')).toHaveText('Никнейм сохранён');
  await expect(main.getByText('new_fan_77', { exact: true })).toBeVisible();

  await page.reload();
  await expect(main.getByText('new_fan_77', { exact: true })).toBeVisible();
  await main.getByRole('button', { name: 'Выйти' }).click();
  await expect(main.getByText('Гостевой режим')).toBeVisible();
  await expect(settings).toHaveCount(0);

  await main.getByRole('button', { name: 'Войти', exact: true }).click();
  await dialog.getByLabel('Никнейм').fill('new_fan_77');
  await dialog.getByLabel('Пароль', { exact: true }).fill('wrong-pass');
  await dialog.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Неверный никнейм или пароль.');
  await dialog.getByLabel('Пароль', { exact: true }).fill(password);
  await dialog.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(main.getByText('new_fan_77', { exact: true })).toBeVisible();
});

test('changes the password only when the confirmation and the current password are correct', async ({
  page,
}) => {
  const user = {
    id: 'password-user',
    name: 'pass_fan',
    username: 'pass_fan',
    email: 'password-user@accounts.invalid',
    emailVerified: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const session = {
    id: 'password-session',
    userId: user.id,
    token: 'test-token',
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  let attempts = 0;
  await page.route('**/api/auth/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/get-session')) {
      await route.fulfill({ json: { user, session } });
    } else if (path.endsWith('/change-password')) {
      attempts += 1;
      expect(route.request().headers()['x-profile-account']).toBe(user.id);
      expect(route.request().postDataJSON()).toEqual({
        currentPassword: attempts === 1 ? 'incorrect-password' : 'current-password',
        newPassword: 'new-secure-password',
      });
      if (attempts === 1) {
        await route.fulfill({ status: 400, json: { code: 'INVALID_PASSWORD' } });
      } else {
        await route.fulfill({ json: { status: true } });
      }
    } else {
      await route.fulfill({ status: 404 });
    }
  });

  await page.goto('/profile');
  const main = page.getByRole('main');
  const settings = main.getByRole('region', { name: 'Аккаунт' });
  const edit = settings.getByRole('button', { name: 'Изменить пароль' });
  await edit.click();

  const current = settings.getByLabel('Текущий пароль');
  const repeat = settings.getByLabel('Повторите новый пароль');
  const save = settings.getByRole('button', { name: 'Сменить пароль' });
  await expect(current).toBeFocused();
  await current.fill('incorrect-password');
  await settings
    .getByLabel('Новый пароль', { exact: true })
    .fill('new-secure-password');
  await repeat.fill('wrong-confirmation');
  await expect(save).toBeDisabled();
  await expect(settings.getByText('Новые пароли не совпадают.')).toBeVisible();
  expect(attempts).toBe(0);

  await repeat.fill('new-secure-password');
  await save.click();
  await expect(settings.getByRole('alert')).toHaveText('Текущий пароль неверен.');
  await current.fill('current-password');
  await save.click();
  await expect(settings.getByRole('status')).toHaveText('Пароль изменён');
  await expect(current).toHaveCount(0);
  await expect(edit).toBeFocused();
  await expect(main.getByText(user.username, { exact: true })).toBeVisible();
});

test('asks for confirmation before deleting the account and returns to guest mode', async ({
  page,
}) => {
  const user = {
    id: 'delete-user',
    name: 'delete_fan',
    username: 'delete_fan',
    email: 'delete-user@accounts.invalid',
    emailVerified: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const session = {
    id: 'delete-session',
    userId: user.id,
    token: 'test-token',
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  let signedIn = true;
  let attempts = 0;
  await page.route('**/api/auth/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/get-session')) {
      await route.fulfill({ json: signedIn ? { user, session } : null });
    } else if (path.endsWith('/delete-user')) {
      attempts += 1;
      expect(route.request().headers()['x-profile-account']).toBe(user.id);
      expect(route.request().postDataJSON()).toEqual({
        password: attempts === 1 ? 'incorrect-password' : 'current-password',
      });
      if (attempts === 1) {
        await route.fulfill({ status: 400, json: { code: 'INVALID_PASSWORD' } });
      } else {
        signedIn = false;
        await route.fulfill({ json: { success: true, message: 'User deleted' } });
      }
    } else {
      await route.fulfill({ status: 404 });
    }
  });

  await page.goto('/profile');
  const main = page.getByRole('main');
  const edit = main.getByRole('button', { name: 'Удалить аккаунт' });
  await edit.click();

  const dialog = page.getByRole('alertdialog', { name: 'Удалить аккаунт?' });
  const cancel = dialog.getByRole('button', { name: 'Отмена' });
  const submit = dialog.getByRole('button', { name: 'Удалить навсегда' });
  const password = dialog.getByLabel('Текущий пароль');
  await expect(cancel).toBeFocused();
  await expect(submit).toBeDisabled();
  await password.fill('irrelevant-password');
  await cancel.click();
  await expect(dialog).toBeHidden();
  await expect(edit).toBeFocused();
  expect(attempts).toBe(0);

  await edit.click();
  await expect(password).toHaveValue('');
  await password.fill('incorrect-password');
  await submit.click();
  await expect(dialog.getByRole('alert')).toHaveText('Текущий пароль неверен.');
  await password.fill('current-password');
  await submit.click();

  await expect(dialog).toBeHidden();
  await expect(main.getByText('Гостевой режим')).toBeVisible();
  await expect(edit).toHaveCount(0);
  await expect(main.getByRole('region', { name: 'Тема' })).toBeVisible();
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

test.describe('authentication on touch devices', () => {
  test.use({ hasTouch: true });

  for (const width of [390, 1180]) {
    test(`keeps the auth dialog above the keyboard and locks the background at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.route('**/api/auth/**', async (route) => {
        if (route.request().url().includes('/get-session')) {
          await route.fulfill({ json: null });
        } else {
          await route.fulfill({ json: { available: true } });
        }
      });
      await page.goto('/predictions?tab=accuracy');
      const accuracy = page.getByRole('region', { name: 'Точность модели' });
      await expect(
        accuracy.getByRole('table', { name: 'Точность по турнирам' }),
      ).toBeVisible();

      await page.evaluate(() => window.scrollTo(0, 400));
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThan(0);

      const trigger = (
        width < 1024
          ? page.getByRole('navigation', { name: 'Разделы' })
          : page.getByRole('banner')
      ).getByRole('button', { name: 'Войти' });
      await expect(trigger).toBeInViewport();
      const originalY = await page.evaluate(() => window.scrollY);

      await trigger.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByRole('heading', { name: 'Войти в аккаунт' }),
      ).toBeFocused();
      await expect
        .poll(() =>
          page.evaluate(() => ({
            scrollY: window.scrollY,
            bodyTop: document.body.getBoundingClientRect().top,
            position: getComputedStyle(document.body).position,
          })),
        )
        .toEqual({ scrollY: 0, bodyTop: -originalY, position: 'fixed' });

      const login = dialog.getByLabel('Никнейм');
      await login.click();
      await expect(login).toBeFocused();
      // Desktop engines do not open the native iOS keyboard. Model a visual
      // viewport that shrinks and moves while the layout viewport stays unchanged.
      await page.evaluate(() => {
        const viewport = window.visualViewport!;
        Object.defineProperties(viewport, {
          height: { configurable: true, value: 340 },
          offsetTop: { configurable: true, value: 24 },
        });
        viewport.dispatchEvent(new Event('resize'));
        viewport.dispatchEvent(new Event('scroll'));
      });

      await expect
        .poll(() =>
          dialog.evaluate((element, viewportWidth) => {
            const box = element.getBoundingClientRect();
            const viewport = window.visualViewport!;
            const bottom = viewport.offsetTop + viewport.height;
            if (box.top < viewport.offsetTop - 1 || box.bottom > bottom + 1)
              return false;
            return viewportWidth < 1024
              ? Math.abs(box.bottom - bottom) <= 1
              : Math.abs(
                  (box.bottom + box.top) / 2 -
                    (viewport.offsetTop + viewport.height / 2),
                ) <= 1;
          }, width),
        )
        .toBe(true);

      async function expectFocusedInputVisible() {
        await expect
          .poll(() =>
            dialog.evaluate((element) => {
              const field = document.activeElement;
              if (!(field instanceof HTMLInputElement) || !element.contains(field))
                return false;
              const input = field.getBoundingClientRect();
              const sheet = element.getBoundingClientRect();
              return input.top >= sheet.top && input.bottom <= sheet.bottom;
            }),
          )
          .toBe(true);
      }

      await expectFocusedInputVisible();
      await dialog.getByRole('radio', { name: 'Регистрация' }).click();
      const repeat = dialog.getByLabel('Повторите пароль');
      await repeat.focus();
      await expect(repeat).toBeFocused();
      await expectFocusedInputVisible();
      await expect
        .poll(() => dialog.evaluate((element) => element.scrollTop))
        .toBeGreaterThan(0);

      await page.mouse.move(10, 4);
      await page.mouse.wheel(0, 500);
      await page.evaluate(() => window.scrollTo(0, 500));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await expect
        .poll(() => page.evaluate(() => document.body.getBoundingClientRect().top))
        .toBe(-originalY);

      // Closing the keyboard expands the same sheet again.
      await page.evaluate(() => {
        const viewport = window.visualViewport!;
        Reflect.deleteProperty(viewport, 'height');
        Reflect.deleteProperty(viewport, 'offsetTop');
        viewport.dispatchEvent(new Event('resize'));
      });
      await expect
        .poll(() =>
          dialog.evaluate((element, viewportWidth) => {
            const box = element.getBoundingClientRect();
            const viewport = window.visualViewport!;
            return viewportWidth < 1024
              ? Math.abs(box.bottom - viewport.offsetTop - viewport.height)
              : Math.abs(
                  (box.bottom + box.top) / 2 -
                    (viewport.offsetTop + viewport.height / 2),
                );
          }, width),
        )
        .toBeLessThanOrEqual(1);

      await dialog.getByRole('button', { name: 'Закрыть' }).click();
      await expect(dialog).toBeHidden();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(originalY);
      await expect(trigger).toBeFocused();
    });
  }
});
