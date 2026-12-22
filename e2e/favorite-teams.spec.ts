import { expect, test } from '@playwright/test';

test('chooses, filters and saves favorites in order and restores them after reload', async ({
  page,
}) => {
  let indexRequests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/search') indexRequests++;
  });
  await page.goto('/');
  const section = page.getByRole('region', { name: 'Мои команды' });
  const open = section.getByRole('button', { name: 'Выбрать команды' });
  await expect(open).toBeEnabled();
  expect(indexRequests).toBe(0);
  await open.click();

  const picker = page.getByRole('dialog', { name: 'Выбрать команды' });
  const input = picker.getByRole('searchbox', { name: 'Найти команду' });
  const competition = picker.getByRole('radiogroup', { name: 'Турнир' });
  const northbridge = picker.getByRole('checkbox', { name: /Northbridge/ });
  const westfield = picker.getByRole('checkbox', { name: /Westfield/ });
  await expect(northbridge).toBeVisible();
  expect(indexRequests).toBe(1);

  await competition.getByRole('radio', { name: 'АПЛ' }).click();
  await expect(picker.getByRole('checkbox', { name: /Eastlake/ })).toHaveCount(0);
  await expect(picker.getByRole('checkbox', { name: /Hillcrest/ })).toHaveCount(0);
  await input.fill('WES');
  await westfield.check();
  await input.fill('NOR');
  await northbridge.check();
  await expect(picker.getByText('Выбрано: 2')).toBeVisible();
  await picker.getByRole('button', { name: 'Сохранить' }).click();
  await expect(picker).toBeHidden();

  const list = section.getByRole('list', { name: 'Избранные команды' });
  await expect(list.getByRole('heading', { level: 3 })).toHaveText([
    'Westfield',
    'Northbridge',
  ]);
  await page.getByRole('button', { name: 'Поиск команд и лиг' }).click();
  const search = page.getByRole('dialog', { name: 'Поиск команд и лиг' });
  await expect(search.getByRole('option', { name: /^АПЛ/ })).toBeVisible();
  expect(indexRequests).toBe(1);
  await search.getByRole('button', { name: 'Закрыть поиск' }).click();

  await page.reload();
  await expect(list.getByRole('heading', { level: 3 })).toHaveText([
    'Westfield',
    'Northbridge',
  ]);

  const edit = section.getByRole('button', { name: 'Изменить команды' });
  await edit.click();
  await expect(westfield).toBeChecked();
  await expect(northbridge).toBeChecked();
  await picker.getByRole('button', { name: 'Сбросить' }).click();
  await expect(picker.getByText('Выбрано: 0')).toBeVisible();
  await picker.getByRole('button', { name: 'Закрыть выбор команд' }).click();
  await expect(list.getByRole('heading', { level: 3 })).toHaveText([
    'Westfield',
    'Northbridge',
  ]);

  await edit.click();
  await expect(westfield).toBeChecked();
  await picker.getByRole('button', { name: 'Сбросить' }).click();
  await picker.getByRole('button', { name: 'Сохранить' }).click();
  await expect(list).toHaveCount(0);
  await expect(open).toBeEnabled();
});

test('opens a bottom sheet on mobile and a centered dialog on desktop', async ({
  page,
}) => {
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 812 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Выбрать команды' }).click();
    const picker = page.getByRole('dialog', { name: 'Выбрать команды' });
    await expect(picker).toBeVisible();
    await expect
      .poll(async () => {
        const box = await picker.boundingBox();
        if (!box) return Infinity;
        return width < 1024
          ? Math.max(
              Math.abs(box.x),
              Math.abs(box.width - width),
              Math.abs(box.y + box.height - 812),
            )
          : Math.max(
              Math.abs(box.x + box.width / 2 - width / 2),
              Math.abs(box.y + box.height / 2 - 406),
            );
      })
      .toBeLessThanOrEqual(1);
    const input = picker.getByRole('searchbox', { name: 'Найти команду' });
    await input.fill('missing team');
    await expect(picker.getByText('Команды не найдены')).toBeVisible();
    await picker.getByRole('button', { name: 'Закрыть выбор команд' }).click();
    await expect(picker).toBeHidden();
  }
});

test('retries the club index after a loading error', async ({ page }) => {
  await page.route('**/api/search', (route) =>
    route.fulfill({ status: 503, json: { error: 'unavailable' } }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Выбрать команды' }).click();
  const picker = page.getByRole('dialog', { name: 'Выбрать команды' });
  await expect(picker.getByRole('alert')).toHaveText('Не удалось загрузить команды');
  await page.unroute('**/api/search');
  await picker.getByRole('button', { name: 'Повторить' }).click();
  await expect(picker.getByRole('checkbox', { name: /Northbridge/ })).toBeVisible();
});

test('adds a favorite from the club profile and restores a removed club at its previous position', async ({
  page,
}) => {
  await page.goto('/teams/901');
  const star = page.getByRole('button', { name: 'Избранное: Northbridge' });
  await expect(star).toBeEnabled();
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  await star.click();
  await expect(star).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/');
  const section = page.getByRole('region', { name: 'Мои команды' });
  const list = section.getByRole('list', { name: 'Избранные команды' });
  await expect(list.getByRole('heading', { level: 3 })).toHaveText(['Northbridge']);

  await section.getByRole('button', { name: 'Изменить команды' }).click();
  const picker = page.getByRole('dialog', { name: 'Выбрать команды' });
  await picker.getByRole('checkbox', { name: /Westfield/ }).check();
  await picker.getByRole('checkbox', { name: /Eastlake/ }).check();
  await picker.getByRole('button', { name: 'Сохранить' }).click();
  await expect(list.getByRole('heading', { level: 3 })).toHaveText([
    'Northbridge',
    'Westfield',
    'Eastlake',
  ]);

  await list.getByRole('button', { name: 'Избранное: Westfield' }).click();
  await expect(list.getByRole('heading', { level: 3 })).toHaveText([
    'Northbridge',
    'Eastlake',
  ]);
  const toast = page
    .getByRole('listitem')
    .filter({ hasText: '«Westfield» убран из избранного' });
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: 'Вернуть' }).click();
  await expect(list.getByRole('heading', { level: 3 })).toHaveText([
    'Northbridge',
    'Westfield',
    'Eastlake',
  ]);
  await page.reload();
  await expect(list.getByRole('heading', { level: 3 })).toHaveText([
    'Northbridge',
    'Westfield',
    'Eastlake',
  ]);

  const clubLink = list.getByRole('link', { name: 'Northbridge', exact: true });
  const crest = clubLink.locator('img, [data-slot="team-logo-fallback"]');
  await expect(crest).toBeVisible();
  await crest.click();
  await expect(page).toHaveURL('/teams/901');
  await expect(star).toHaveAttribute('aria-pressed', 'true');
  await star.click();
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  const profileToast = page
    .getByRole('listitem')
    .filter({ hasText: '«Northbridge» убран из избранного' });
  await profileToast.getByRole('button', { name: 'Вернуть' }).click();
  await expect(star).toHaveAttribute('aria-pressed', 'true');
});

test('loads favorite card data with standings, last and next fixtures and the saved forecast', async ({
  request,
}) => {
  const response = await request.get(
    '/api/favorite-teams?ids=903,901,904,999999999',
  );
  expect(response.ok()).toBe(true);
  const { cards } = await response.json();
  expect(cards.map((entry: { teamId: number }) => entry.teamId)).toEqual([
    903, 901, 904, 999999999,
  ]);
  expect(cards[0].card).toMatchObject({
    team: { id: 903, name: 'Eastlake' },
    league: { code: 'CL' },
    nextMatch: {
      id: 900004,
      prediction: {
        percentages: { home: 50, draw: 30, away: 20 },
        favorite: 'home',
      },
    },
  });
  expect(cards[1].card).toMatchObject({
    team: { id: 901, name: 'Northbridge' },
    league: { code: 'PL', standing: { position: 3, points: 9 } },
    form: ['L', 'W', 'L', 'W', 'W'],
    lastMatch: {
      id: 900001,
      homeTeam: 'Northbridge',
      awayTeam: 'Westfield',
      score: { home: 2, away: 1 },
      result: 'W',
    },
    nextMatch: { id: 900005 },
  });
  expect(cards[1].card.nextMatch.prediction).toBeUndefined();
  expect(cards[2].card).toMatchObject({
    team: { id: 904, name: 'Hillcrest' },
    form: [],
    lastMatch: null,
    nextMatch: null,
  });
  expect(cards[3].card).toBeNull();
});

test('shows populated favorite cards and retries unavailable card data', async ({
  page,
}) => {
  await page.route('**/api/favorite-teams?*', (route) =>
    route.fulfill({ status: 503, json: { error: 'unavailable' } }),
  );
  await page.goto('/');
  const section = page.getByRole('region', { name: 'Мои команды' });
  await section.getByRole('button', { name: 'Выбрать команды' }).click();
  const picker = page.getByRole('dialog', { name: 'Выбрать команды' });
  await picker.getByRole('checkbox', { name: /Northbridge/ }).check();
  await picker.getByRole('checkbox', { name: /Eastlake/ }).check();
  await picker.getByRole('button', { name: 'Сохранить' }).click();
  const list = section.getByRole('list', { name: 'Избранные команды' });
  const northbridge = list
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: 'Northbridge' }) });
  const eastlake = list
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: 'Eastlake' }) });
  await expect(northbridge.getByRole('alert')).toHaveText(
    'Не удалось загрузить данные команды',
  );
  await expect(eastlake.getByRole('alert')).toBeVisible();

  await page.unroute('**/api/favorite-teams?*');
  await northbridge.getByRole('button', { name: 'Повторить' }).click();
  await eastlake.getByRole('button', { name: 'Повторить' }).click();
  await expect(northbridge.getByText(/3-е место · 9 очк/)).toBeVisible();
  await expect(
    northbridge
      .getByRole('list', { name: 'Форма от раннего матча к последнему' })
      .getByRole('listitem'),
  ).toHaveCount(5);
  await expect(northbridge.locator('a[href="/matches/900001"]')).toContainText(
    '2 : 1',
  );
  await expect(northbridge.locator('a[href="/matches/900005"]')).toContainText(
    'Без прогноза',
  );
  await expect(eastlake.locator('a[href="/matches/900004"]')).toContainText(
    'Прогноз: победа хозяев 50%',
  );
});

test('loads a selection larger than one card batch in its original order', async ({
  page,
}) => {
  const ids = Array.from({ length: 10 }, (_, index) => 10 - index);
  const batches: number[][] = [];
  await page.addInitScript(
    (teamIds) =>
      localStorage.setItem(
        'football-favorite-teams',
        JSON.stringify({ state: { teamIds }, version: 1 }),
      ),
    ids,
  );
  await page.route('**/api/favorite-teams?*', (route) => {
    const requested = new URL(route.request().url()).searchParams
      .get('ids')!
      .split(',')
      .map(Number);
    batches.push(requested);
    return route.fulfill({
      json: {
        cards: requested.map((id) => ({
          teamId: id,
          card: {
            team: { id, name: `Club ${id}` },
            form: [],
            lastMatch: null,
            nextMatch: null,
          },
        })),
      },
    });
  });
  await page.goto('/');
  const list = page.getByRole('list', { name: 'Избранные команды' });
  await expect(list.getByRole('heading', { level: 3 })).toHaveText(
    ids.map((id) => `Club ${id}`),
  );
  expect(batches.map((batch) => batch.length)).toEqual([8, 2]);
});

test('keeps favorite card scrolling inside the mobile viewport', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'football-favorite-teams',
      JSON.stringify({ state: { teamIds: [901, 902, 903] }, version: 1 }),
    );
  });
  await page.goto('/');
  const list = page.getByRole('list', { name: 'Избранные команды' });
  await expect(list.getByRole('heading', { level: 3 })).toHaveText([
    'Northbridge',
    'Westfield',
    'Eastlake',
  ]);
  await page.setViewportSize({ width: 393, height: 852 });
  expect(
    await list.evaluate((element) => element.scrollWidth > element.clientWidth),
  ).toBe(true);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(393);
  const navigation = page.getByRole('navigation', { name: 'Разделы' });
  await expect
    .poll(async () => {
      const box = await navigation.boundingBox();
      return box ? Math.abs(box.y + box.height - 852) : Infinity;
    })
    .toBeLessThanOrEqual(1);
});

test('highlights a favorite club in standings and the season forecast at 320 pixels', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'football-favorite-teams',
      JSON.stringify({ state: { teamIds: [901] }, version: 1 }),
    );
  });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/leagues/pl');
  const standings = page.getByRole('table', { name: 'Турнирная таблица' });
  const standing = standings.getByRole('row', { name: /Northbridge/ });
  await expect(standing.locator('[data-favorite-team]')).toHaveCount(1);
  await expect(standing.getByRole('cell').first()).toHaveText(/^3/);
  await expect(standing.getByRole('link')).toHaveAttribute('href', '/teams/901');
  for (const cell of [
    standing.getByRole('cell').first(),
    standing.getByRole('rowheader'),
  ]) {
    expect(
      await cell.evaluate((element) => getComputedStyle(element).backgroundImage),
    ).toContain('linear-gradient');
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);

  await page
    .getByRole('navigation', { name: 'Вкладки лиги' })
    .getByRole('link', { name: 'Прогноз сезона' })
    .click();
  await expect(page).toHaveURL('/leagues/pl?tab=forecast');
  const forecast = page.getByRole('table', { name: 'Ожидаемые очки' });
  const favoriteRow = forecast.getByRole('row', { name: /Northbridge/ });
  const otherRow = forecast.getByRole('row', { name: /Westfield/ });
  await expect(favoriteRow.locator('[data-favorite-team]')).toHaveCount(1);
  await expect(otherRow.locator('[data-favorite-team]')).toHaveCount(0);
  expect(
    await favoriteRow.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    ),
  ).not.toBe(
    await otherRow.evaluate((element) => getComputedStyle(element).backgroundColor),
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
