import { expect, test, type Page } from '@playwright/test';

type AccountKey = 'alice' | 'bob';
type Favorites = { teamIds: number[]; revision: number };
type Mutation =
  | { action: 'merge'; teamIds: number[] }
  | { action: 'replace'; teamIds: number[]; revision: number };

const usernames: Record<AccountKey, string> = { alice: 'alice77', bob: 'bob77' };

async function mockAccounts(page: Page, initialAccount: AccountKey | null = null) {
  let active = initialAccount;
  let failMerge = false;
  let pendingFailure: Promise<void> | null = null;
  let conflictCount = 0;
  const favorites: Record<AccountKey, Favorites> = {
    alice:
      initialAccount === 'alice'
        ? { teamIds: [902, 901], revision: 1 }
        : { teamIds: [], revision: 0 },
    bob: { teamIds: [904], revision: 1 },
  };

  function identity(account: AccountKey) {
    const now = new Date().toISOString();
    const user = {
      id: account,
      name: usernames[account],
      username: usernames[account],
      email: `${account}@accounts.invalid`,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
    };
    return {
      user,
      session: {
        id: `session-${account}`,
        userId: account,
        token: `token-${account}`,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        createdAt: now,
        updatedAt: now,
      },
    };
  }

  await page.route('**/api/auth/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/get-session')) {
      await route.fulfill({ json: active ? identity(active) : null });
    } else if (path.endsWith('/is-username-available')) {
      await route.fulfill({ json: { available: true } });
    } else if (
      path.endsWith('/sign-up/username') ||
      path.endsWith('/sign-in/username')
    ) {
      const body = route.request().postDataJSON();
      active = body.username === usernames.bob ? 'bob' : 'alice';
      const { user, session } = identity(active);
      await route.fulfill({ json: { user, token: session.token } });
    } else if (path.endsWith('/sign-out')) {
      active = null;
      await route.fulfill({ json: { success: true } });
    } else {
      await route.fulfill({ status: 404 });
    }
  });

  await page.route('**/api/account/theme', (route) =>
    route.fulfill({ json: { theme: 'system' } }),
  );
  await page.route('**/api/account/favorites', async (route) => {
    const account = active;
    if (!account || route.request().headers()['x-favorites-account'] !== account) {
      await route.fulfill({
        status: 409,
        json: { code: 'FAVORITES_ACCOUNT_CHANGED' },
      });
      return;
    }
    const current = favorites[account];
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: { favorites: current } });
      return;
    }
    const mutation: Mutation = route.request().postDataJSON();
    if (mutation.action === 'merge' && failMerge) {
      failMerge = false;
      await route.fulfill({ status: 503, json: { code: 'FAVORITES_UNAVAILABLE' } });
      return;
    }
    if (mutation.action === 'replace' && pendingFailure) {
      const wait = pendingFailure;
      pendingFailure = null;
      await wait;
      await route.fulfill({ status: 503, json: { code: 'FAVORITES_UNAVAILABLE' } });
      return;
    }
    if (mutation.action === 'replace' && mutation.revision !== current.revision) {
      conflictCount++;
      await route.fulfill({
        status: 409,
        json: { code: 'FAVORITES_CONFLICT', favorites: current },
      });
      return;
    }
    const teamIds =
      mutation.action === 'merge'
        ? [...new Set([...current.teamIds, ...mutation.teamIds])]
        : mutation.teamIds;
    favorites[account] = { teamIds, revision: current.revision + 1 };
    await route.fulfill({
      json: { favorites: favorites[account], ignoredTeamIds: [] },
    });
  });

  return {
    favorites,
    conflicts: () => conflictCount,
    failNextMerge: () => {
      failMerge = true;
    },
    holdFailedSave: () => {
      let release!: () => void;
      pendingFailure = new Promise((resolve) => {
        release = resolve;
      });
      return release;
    },
  };
}

async function signInFromHome(page: Page, account: AccountKey, register = false) {
  const section = page.getByRole('region', { name: 'Мои команды' });
  await section.getByRole('button', { name: 'Вход в аккаунт' }).click();
  const dialog = page.getByRole('dialog');
  if (register) await dialog.getByRole('radio', { name: 'Регистрация' }).click();
  await dialog.getByLabel('Никнейм').fill(usernames[account]);
  if (register) await expect(dialog.getByText('Никнейм свободен.')).toBeVisible();
  await dialog.getByLabel('Пароль', { exact: true }).fill('secure-pass');
  if (register) await dialog.getByLabel('Повторите пароль').fill('secure-pass');
  await dialog
    .getByRole('button', {
      name: register ? 'Создать аккаунт' : 'Войти',
      exact: true,
    })
    .click();
  await expect(dialog).toBeHidden();
}

async function signOutToHome(page: Page) {
  await page.goto('/profile');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Выйти' }).click();
  await expect(main.getByText('Гостевой режим')).toBeVisible();
  await page.goto('/');
  const section = page.getByRole('region', { name: 'Мои команды' });
  await expect(
    section.getByRole('button', { name: 'Выбрать команды' }),
  ).toBeEnabled();
  await expect(section.getByRole('list', { name: 'Избранные команды' })).toHaveCount(
    0,
  );
}

async function guestIds(page: Page) {
  return page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('football-favorite-teams') ?? '{}').state
        ?.teamIds,
  );
}

test('merges the guest selection after registration, retries a failure and isolates the next account', async ({
  page,
}) => {
  const server = await mockAccounts(page);
  await page.goto('/');
  const section = page.getByRole('region', { name: 'Мои команды' });
  const list = section.getByRole('list', { name: 'Избранные команды' });
  const headings = list.getByRole('heading', { level: 3 });

  await section.getByRole('button', { name: 'Выбрать команды' }).click();
  const picker = page.getByRole('dialog', { name: 'Выбрать команды' });
  await picker.getByRole('checkbox', { name: /Westfield/ }).check();
  await picker.getByRole('checkbox', { name: /Northbridge/ }).check();
  await picker.getByRole('button', { name: 'Сохранить' }).click();
  await expect(headings).toHaveText(['Westfield', 'Northbridge']);
  expect(await guestIds(page)).toEqual([902, 901]);

  server.failNextMerge();
  await signInFromHome(page, 'alice', true);
  await expect(
    section.getByText('Не удалось синхронизировать избранное.'),
  ).toBeVisible();
  expect(await guestIds(page)).toEqual([902, 901]);
  expect(server.favorites.alice.teamIds).toEqual([]);

  await section.getByRole('button', { name: 'Повторить' }).click();
  await expect(headings).toHaveText(['Westfield', 'Northbridge']);
  await expect(
    section.getByText('Избранное синхронизируется между устройствами.'),
  ).toBeVisible();
  expect(server.favorites.alice.teamIds).toEqual([902, 901]);
  expect(await guestIds(page)).toEqual([]);

  await signOutToHome(page);
  await signInFromHome(page, 'bob');
  await expect(headings).toHaveText(['Hillcrest']);
  await signOutToHome(page);
  await signInFromHome(page, 'alice');
  await expect(headings).toHaveText(['Westfield', 'Northbridge']);
  await page.reload();
  await expect(headings).toHaveText(['Westfield', 'Northbridge']);
  expect(await guestIds(page)).toEqual([]);
});

test('rebases a favorite change over a newer server revision and rolls back an unavailable save', async ({
  page,
}) => {
  const server = await mockAccounts(page, 'alice');
  await page.goto('/');
  const section = page.getByRole('region', { name: 'Мои команды' });
  const list = section.getByRole('list', { name: 'Избранные команды' });
  const headings = list.getByRole('heading', { level: 3 });
  await expect(headings).toHaveText(['Westfield', 'Northbridge']);

  // Another device adds Eastlake after this page loads its list.
  server.favorites.alice = { teamIds: [902, 901, 903], revision: 2 };
  await list.getByRole('button', { name: 'Избранное: Westfield' }).click();
  await expect(headings).toHaveText(['Northbridge', 'Eastlake']);
  await expect(
    section.getByText('Избранное синхронизируется между устройствами.'),
  ).toBeVisible();
  expect(server.conflicts()).toBe(1);
  expect(server.favorites.alice.teamIds).toEqual([901, 903]);

  const toast = page
    .getByRole('listitem')
    .filter({ hasText: '«Westfield» убран из избранного' });
  await toast.getByRole('button', { name: 'Вернуть' }).click();
  await expect(headings).toHaveText(['Westfield', 'Northbridge', 'Eastlake']);
  await expect(
    section.getByText('Избранное синхронизируется между устройствами.'),
  ).toBeVisible();
  expect(server.favorites.alice.teamIds).toEqual([902, 901, 903]);

  const release = server.holdFailedSave();
  await list.getByRole('button', { name: 'Избранное: Northbridge' }).click();
  await expect(headings).toHaveText(['Westfield', 'Eastlake']);
  release();
  await expect(
    section.getByText('Не удалось синхронизировать избранное.'),
  ).toBeVisible();
  await expect(headings).toHaveText(['Westfield', 'Northbridge', 'Eastlake']);
  expect(server.favorites.alice.teamIds).toEqual([902, 901, 903]);

  await section.getByRole('button', { name: 'Повторить' }).click();
  await expect(
    section.getByText('Избранное синхронизируется между устройствами.'),
  ).toBeVisible();
  await page.reload();
  await expect(headings).toHaveText(['Westfield', 'Northbridge', 'Eastlake']);
});

test('reorders profile favorites with the keyboard and saves the new home order', async ({
  page,
}) => {
  const server = await mockAccounts(page, 'alice');
  await page.goto('/profile');
  const list = page.getByRole('list', { name: 'Порядок команд' });
  const links = list.getByRole('link');
  await expect(links).toHaveText(['Westfield', 'Northbridge']);

  const handle = list.getByRole('button', { name: 'Переместить Northbridge' });

  async function moveNorthbridgeUp() {
    await page.keyboard.press('Space');
    await expect(page.getByText('Позиция 2 из 2.')).toHaveCount(1);
    // dnd-kit registers its keydown listener in a timer after activating the drag.
    await page.evaluate(
      () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
    );
    await page.keyboard.press('ArrowUp');
    await expect(page.getByText('Позиция 1 из 2.')).toHaveCount(1);
  }

  await handle.focus();
  await moveNorthbridgeUp();
  await page.keyboard.press('Escape');
  await expect(links).toHaveText(['Westfield', 'Northbridge']);
  expect(server.favorites.alice.revision).toBe(1);

  await expect(handle).toBeFocused();
  await moveNorthbridgeUp();
  await page.keyboard.press('Space');
  await expect(links).toHaveText(['Northbridge', 'Westfield']);
  await expect.poll(() => server.favorites.alice.teamIds).toEqual([901, 902]);

  await page.reload();
  await expect(links).toHaveText(['Northbridge', 'Westfield']);
  await page.goto('/');
  await expect(
    page
      .getByRole('list', { name: 'Избранные команды' })
      .getByRole('heading', { level: 3 }),
  ).toHaveText(['Northbridge', 'Westfield']);
});

test('reorders profile favorites by dragging on desktop and mobile', async ({
  page,
  isMobile,
}) => {
  const server = await mockAccounts(page, 'alice');
  await page.goto('/profile');
  const list = page.getByRole('list', { name: 'Порядок команд' });
  const links = list.getByRole('link');
  await expect(links).toHaveText(['Westfield', 'Northbridge']);
  const handle = list.getByRole('button', { name: 'Переместить Westfield' });
  await handle.scrollIntoViewIfNeeded();
  const from = (await handle.boundingBox())!;
  const to = (await list
    .getByRole('button', { name: 'Переместить Northbridge' })
    .boundingBox())!;
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  const endY = to.y + to.height / 2;

  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    });
    for (let step = 1; step <= 8; step++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y + ((endY - y) * step) / 8 }],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, endY, { steps: 10 });
    await expect(page.getByText('Позиция 2 из 2.')).toHaveCount(1);
    await page.mouse.up();
  }
  await expect(links).toHaveText(['Northbridge', 'Westfield']);
  await expect.poll(() => server.favorites.alice.teamIds).toEqual([901, 902]);
});
