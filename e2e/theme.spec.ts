import { expect, test } from '@playwright/test';

test('a chosen theme survives navigation and reload', async ({ page }) => {
  await page.goto('/profile');
  const dark = page.getByRole('radio', { name: 'Тёмная', exact: true });
  const light = page.getByRole('radio', { name: 'Светлая', exact: true });
  await expect(page.getByRole('radio', { name: 'Системная' })).toBeChecked();

  await dark.click();
  await expect(dark).toBeChecked();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(dark).toBeChecked();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);

  await page
    .getByRole('navigation', { name: 'Разделы' })
    .getByRole('link', {
      name: 'Календарь',
      exact: true,
    })
    .click();
  await expect(page).toHaveURL('/calendar');
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await page.goBack();
  await expect(dark).toBeChecked();

  await light.click();
  await page.reload();
  await expect(light).toBeChecked();
  await expect(page.locator('html')).toHaveClass(/\blight\b/);
});

test('system theme follows the device until the user overrides it', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/profile');
  const system = page.getByRole('radio', { name: 'Системная' });
  await expect(system).toBeChecked();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveClass(/\blight\b/);

  await page.getByRole('radio', { name: 'Тёмная', exact: true }).click();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await system.click();
  await expect(system).toBeChecked();
  await expect(page.locator('html')).toHaveClass(/\blight\b/);
  await page.reload();
  await expect(system).toBeChecked();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
});

test('applies the account theme, saves a change and restores the guest theme on sign-out', async ({
  page,
}) => {
  let signedIn = false;
  let savedTheme = 'dark';
  const user = {
    id: 'theme-user',
    name: 'theme_fan',
    username: 'theme_fan',
    email: 'account@accounts.invalid',
    emailVerified: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const session = {
    id: 'theme-session',
    userId: user.id,
    token: 'test-token',
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await page.route('**/api/auth/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/get-session')) {
      await route.fulfill({ json: signedIn ? { user, session } : null });
    } else if (path.endsWith('/sign-in/username')) {
      signedIn = true;
      await route.fulfill({ json: { user, token: session.token } });
    } else if (path.endsWith('/sign-out')) {
      signedIn = false;
      await route.fulfill({ json: { success: true } });
    } else {
      await route.fulfill({ status: 404 });
    }
  });
  await page.route('**/api/account/favorites', (route) =>
    route.fulfill({ json: { favorites: { teamIds: [], revision: 0 } } }),
  );
  await page.route('**/api/account/theme', async (route) => {
    expect(signedIn).toBe(true);
    expect(route.request().headers()['x-theme-account']).toBe(user.id);
    if (route.request().method() === 'POST') {
      savedTheme = route.request().postDataJSON().theme;
    }
    await route.fulfill({ json: { theme: savedTheme } });
  });

  await page.goto('/profile');
  const main = page.getByRole('main');
  const light = main.getByRole('radio', { name: 'Светлая' });
  const dark = main.getByRole('radio', { name: 'Тёмная' });
  const system = main.getByRole('radio', { name: 'Системная' });
  await light.click();
  await expect(light).toBeChecked();
  await expect(page.locator('html')).toHaveClass(/\blight\b/);

  await main.getByRole('button', { name: 'Войти', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Никнейм').fill(user.username);
  await dialog.getByLabel('Пароль', { exact: true }).fill('secure-pass');
  await dialog.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(dark).toBeChecked();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);

  await system.click();
  await expect.poll(() => savedTheme).toBe('system');
  await expect(system).toBeChecked();
  await page.reload();
  await expect(system).toBeChecked();
  await expect(system).toBeEnabled();
  await main.getByRole('button', { name: 'Выйти' }).click();
  await expect(light).toBeChecked();
  await expect(page.locator('html')).toHaveClass(/\blight\b/);
  expect(savedTheme).toBe('system');
});
