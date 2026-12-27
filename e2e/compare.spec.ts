import { expect, test } from '@playwright/test';

const firstNorthbridge = 'Первая команда — Northbridge Athletic Football Club';
const secondWestfield = 'Вторая команда — Westfield United Football Club';

test('publishes canonical and share metadata for the selected comparison', async ({
  page,
  request,
}) => {
  const path = '/compare?b=901&utm_source=share&a=902';
  const canonical = 'https://andrei-udalov-score.vercel.app/compare?a=902&b=901';
  const title =
    'Westfield United Football Club — Northbridge Athletic Football Club';

  await page.goto(path);
  await expect(page).toHaveTitle(`${title} · Udalov Score`);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    canonical,
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    'content',
    canonical,
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    'content',
    title,
  );

  const image = page.locator('meta[property="og:image"]');
  await expect(image).toHaveAttribute('content', /^https:/);
  const url = new URL((await image.getAttribute('content')) ?? '', page.url());
  expect(url.pathname + url.search).toBe('/compare/share-image?a=902&b=901');

  const crawler = await request.get(path, {
    headers: { 'user-agent': 'TelegramBot (like TwitterBot)' },
  });
  const head = (await crawler.text()).split('</head>', 1)[0];
  expect(head).toContain('property="og:image"');
  expect(head).toContain('/compare/share-image?a=902&amp;b=901');

  const response = await request.get(url.pathname + url.search);
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toBe('image/png');
  const png = await response.body();
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(png.readUInt32BE(16)).toBe(1200);
  expect(png.readUInt32BE(20)).toBe(630);
});

test('uses the comparison landing URL when there is no valid pair', async ({
  page,
  request,
}) => {
  for (const query of [
    'a=901',
    'a=901&b=901',
    'a=901&a=902&b=903',
    'a=901&b=999999',
  ]) {
    await page.goto(`/compare?${query}`);
    await expect(page).toHaveTitle('Сравнение · Udalov Score');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://andrei-udalov-score.vercel.app/compare',
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);

    const image = await request.get(`/compare/share-image?${query}`);
    expect(image.status()).toBe(404);
  }
});

test('searches and swaps distinct teams, restoring the selection after reload', async ({
  page,
}) => {
  await page.goto('/compare?a=901');

  const first = page.getByRole('button', { name: firstNorthbridge });
  await expect(first).toBeVisible();
  await expect(first).toContainText('АПЛ');
  await expect(first).not.toContainText('Лига 1');

  await page.getByRole('button', { name: 'Вторая команда', exact: true }).click();
  await expect(page.getByRole('option', { name: /Northbridge/ })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await page.getByRole('combobox', { name: 'Найти клуб' }).fill('Westfield');
  await page.getByRole('option', { name: /Westfield/ }).click();
  await expect(page).toHaveURL('/compare?a=901&b=902');
  await expect(page.getByRole('button', { name: secondWestfield })).toBeVisible();

  await page.getByRole('button', { name: 'Поменять команды местами' }).click();
  await expect(page).toHaveURL('/compare?a=902&b=901');
  const swappedFirst = page.getByRole('button', {
    name: 'Первая команда — Westfield United Football Club',
  });
  await expect(swappedFirst).toBeVisible();

  await page.reload();
  await expect(swappedFirst).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Вторая команда — Northbridge Athletic Football Club',
    }),
  ).toBeVisible();
});

test('opens comparison with a team preselected from its profile', async ({
  page,
}) => {
  await page.goto('/teams/901');
  const compare = page.getByRole('link', { name: 'Сравнить с…' });
  await expect(compare).toHaveAttribute('href', '/compare?a=901');
  await compare.click();
  await expect(page).toHaveURL('/compare?a=901');
  await expect(page.getByRole('button', { name: firstNorthbridge })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Вторая команда', exact: true }),
  ).toBeVisible();
});

test('keeps a known club outside current rosters selected from its profile', async ({
  page,
}) => {
  await page.goto('/teams/904');
  await page.getByRole('link', { name: 'Сравнить с…' }).click();
  await expect(page).toHaveURL('/compare?a=904');
  await expect(
    page.getByRole('button', {
      name: 'Первая команда — Hillcrest Town Football Club',
    }),
  ).toContainText('Вне текущих турниров');
});

test('opens comparison from the home page at a narrow viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/');
  const compare = page
    .getByRole('main')
    .getByRole('link', { name: 'Сравнение', exact: true });
  await expect(compare).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await compare.click();
  await expect(page).toHaveURL('/compare');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Сравнение команд',
  );
});

test('calculates a hypothetical match in the shared domestic league and switches the host', async ({
  page,
}) => {
  await page.goto('/compare?a=901&b=902');
  const forecast = page.getByRole('region', { name: 'Если бы играли сейчас' });
  await expect(forecast).toContainText('Турнир для прогноза — АПЛ');
  await expect(forecast.getByText('Самый вероятный счёт')).toBeVisible();

  const venues = forecast.getByRole('group', { name: 'Кто играет дома' });
  const first = venues.getByRole('button', { name: 'Northbridge' });
  const second = venues.getByRole('button', { name: 'Westfield' });
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(forecast.getByText('Northbridge · дома')).toBeVisible();
  await second.click();
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await expect(forecast.getByText('Westfield · дома')).toBeVisible();
  await expect(forecast.getByText('Northbridge · в гостях')).toBeVisible();
  await page.getByRole('button', { name: 'Поменять команды местами' }).click();
  await expect(page).toHaveURL('/compare?a=902&b=901');
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await expect(forecast.getByText('Westfield · дома')).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect
    .poll(() =>
      venues
        .locator('button .truncate')
        .evaluateAll((labels) =>
          labels.every((label) => label.scrollWidth <= label.clientWidth),
        ),
    )
    .toBe(true);
  await forecast.getByRole('link', { name: 'Как работает модель' }).click();
  await expect(page).toHaveURL('/predictions?tab=method#model-pipeline');
  await expect(
    page.getByRole('heading', { name: 'Как устроена модель' }),
  ).toBeInViewport();
});

test('uses CL as the common context for clubs without a shared domestic league', async ({
  page,
}) => {
  await page.goto('/compare?a=901&b=903');
  const forecast = page.getByRole('region', { name: 'Если бы играли сейчас' });
  await expect(forecast).toContainText('Прогноз в контексте Лиги чемпионов');
  await expect(forecast.getByText('Недостаточно данных для прогноза')).toBeVisible();
  const stats = page.getByRole('region', { name: 'Показатели сезона' });
  await expect(
    stats.getByRole('columnheader', { name: /Northbridge/ }),
  ).toContainText('Лига чемпионов');
  await expect(stats.getByRole('columnheader', { name: /Eastlake/ })).toContainText(
    'Лига чемпионов',
  );
  const strengths = page.getByRole('region', { name: 'Сила относительно лиги' });
  await expect(
    strengths.getByText('Недостаточно данных для оценки силы'),
  ).toBeVisible();
  const attack = strengths.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: 'Атака дома', exact: true }),
  });
  await expect(attack.getByRole('cell')).toHaveText(['—', '—']);
  const accuracy = page.getByRole('region', { name: 'Точность модели по командам' });
  await expect(
    accuracy.getByText('Нет оценённых матчей', { exact: true }),
  ).toHaveCount(2);
});

test('explains why a pair without a shared competition has no forecast', async ({
  page,
}) => {
  await page.goto('/compare?a=901&b=904');
  const forecast = page.getByRole('region', { name: 'Если бы играли сейчас' });
  await expect(forecast.getByText('Нет общего турнира для прогноза')).toBeVisible();
  const stats = page.getByRole('region', { name: 'Показатели сезона' });
  await expect(
    stats.getByRole('columnheader', { name: /Northbridge/ }),
  ).toContainText('АПЛ');
  await expect(stats.getByRole('columnheader', { name: /Hillcrest/ })).toContainText(
    'Нет данных',
  );
});

test('shows position and points using the shared tournament history', async ({
  page,
}) => {
  await page.goto('/compare?a=901&b=902');
  const position = page.getByRole('region', { name: 'Место по турам' });
  const points = page.getByRole('region', { name: 'Очки нарастающим итогом' });
  await expect(
    position.getByLabel('Значения за тур 3').getByText('4', { exact: true }),
  ).toBeVisible();
  await expect(
    points.getByLabel('Значения за тур 3').getByText('7', { exact: true }),
  ).toBeVisible();
  await expect(
    points.getByLabel('Значения за тур 3').getByText('Нет данных'),
  ).toBeVisible();
  await position.getByRole('button', { name: 'Предыдущий тур на графике' }).click();
  await expect(
    position.getByLabel('Значения за тур 2').getByText('Нет данных'),
  ).toHaveCount(2);
});

test('plots points per match when the clubs have no shared tournament', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/compare?a=901&b=904');
  const pace = page.getByRole('region', { name: 'Очки за матч нарастающим итогом' });
  await expect(
    pace.getByLabel('Значения после матча 11').getByText('1,64'),
  ).toBeVisible();
  await expect(
    pace.getByLabel('Значения после матча 11').getByText('Нет данных'),
  ).toBeVisible();
  await pace.getByRole('button', { name: 'Предыдущий матч на графике' }).click();
  await expect(
    pace.getByLabel('Значения после матча 10').getByText('1,50'),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Место по турам' })).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test('compares season metrics and preserves the table on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/compare?a=901&b=902');
  const stats = page.getByRole('region', { name: 'Показатели сезона' });
  await expect(
    stats.getByRole('columnheader', { name: /Northbridge/ }),
  ).toContainText('АПЛ');
  const points = stats
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: 'Очки', exact: true }) });
  await expect(points.getByRole('cell')).toHaveText(['18', '15']);
  const perGame = stats.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: 'Очки за матч', exact: true }),
  });
  await expect(perGame.getByRole('cell')).toHaveText(['1,64', '1,36']);

  const strengths = page.getByRole('region', { name: 'Сила относительно лиги' });
  const homeSample = strengths.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: 'Матчи в выборке дома', exact: true }),
  });
  await expect(homeSample.getByRole('cell')).toHaveText(['6', '5']);
  const awaySample = strengths.getByRole('row').filter({
    has: page.getByRole('rowheader', {
      name: 'Матчи в выборке в гостях',
      exact: true,
    }),
  });
  await expect(awaySample.getByRole('cell')).toHaveText(['5', '6']);
  const attack = strengths.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: 'Атака дома', exact: true }),
  });
  await expect(attack.getByRole('cell')).toHaveText(['1,00', '1,00']);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test('shows only the five latest meetings, mirrors the balance and opens a match', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/compare?a=901&b=902');
  const meetings = page.getByRole('region', { name: 'Личные встречи' });
  const balance = meetings.getByLabel('Баланс личных встреч');
  await expect(balance.locator('dd')).toHaveText(['3', '0', '2']);
  await expect
    .poll(() =>
      balance
        .locator('dd')
        .evaluateAll(
          (values) =>
            new Set(
              values.map((value) => Math.round(value.getBoundingClientRect().top)),
            ).size,
        ),
    )
    .toBe(1);
  await expect(meetings.getByText('6 : 5', { exact: true })).toBeVisible();
  await expect(meetings.getByRole('link')).toHaveCount(5);
  await expect(meetings.getByRole('link').first()).toHaveAttribute(
    'href',
    '/matches/900001',
  );

  await page.getByRole('button', { name: 'Поменять команды местами' }).click();
  await expect(page).toHaveURL('/compare?a=902&b=901');
  await expect(balance.locator('dd')).toHaveText(['2', '0', '3']);
  await expect(meetings.getByText('5 : 6', { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await meetings.getByRole('link').first().click();
  await expect(page).toHaveURL('/matches/900001');
});

test('shows an honest empty state for clubs without saved meetings', async ({
  page,
}) => {
  await page.goto('/compare?a=901&b=904');
  const meetings = page.getByRole('region', { name: 'Личные встречи' });
  await expect(meetings.getByText('Встреч в доступных данных нет')).toBeVisible();
});

test('compares published prediction accuracy with the sample size and tournament benchmark', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/compare?a=901&b=902');
  const accuracy = page.getByRole('region', { name: 'Точность модели по командам' });
  await expect(accuracy.getByText('1 из 1', { exact: true })).toHaveCount(2);
  await expect(accuracy.getByText(/100\s*%/)).toHaveCount(2);
  const score = accuracy.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: 'Brier score', exact: true }),
  });
  await expect(score.getByRole('cell')).toHaveText(['0,380', '0,380']);
  const benchmark = accuracy.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: 'Brier по турниру', exact: true }),
  });
  await expect(benchmark.getByRole('cell')).toHaveText(['0,380', '0,380']);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);

  await page.goto('/compare?a=901&b=904');
  await expect(accuracy.getByText('1 из 1', { exact: true })).toBeVisible();
  await expect(score.getByRole('cell')).toHaveText(['0,380', '—']);
});

test('keeps both team names readable on mobile after client navigation and while scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/teams/901');
  await page.getByRole('link', { name: 'Сравнить с…' }).click();
  await expect(page).toHaveURL('/compare?a=901');
  await page.getByRole('button', { name: 'Вторая команда', exact: true }).click();
  await page.getByRole('combobox', { name: 'Найти клуб' }).fill('Westfield');
  await page.getByRole('option', { name: /Westfield/ }).click();
  await expect(page).toHaveURL('/compare?a=901&b=902');

  const controls = page.getByRole('group', { name: 'Команды для сравнения' });
  const selected = page.getByRole('group', { name: 'Выбранные команды' });
  await expect(controls).toBeVisible();
  await expect(
    controls.getByRole('button', { name: secondWestfield }),
  ).toBeEnabled();
  await expect(selected).toBeHidden();

  const venues = page.getByRole('group', { name: 'Кто играет дома' });
  await expect(venues.getByRole('button', { name: 'Northbridge' })).toBeVisible();
  await expect(venues.getByRole('button', { name: 'Westfield' })).toBeVisible();
  await expect
    .poll(() =>
      venues.getByRole('button').evaluateAll((buttons) => {
        const [first, second] = buttons;
        return (
          !!first &&
          !!second &&
          Math.abs(
            first.getBoundingClientRect().width -
              second.getBoundingClientRect().width,
          ) <= 1
        );
      }),
    )
    .toBe(true);
  await expect
    .poll(() =>
      venues
        .locator('button .truncate')
        .evaluateAll(
          (labels) =>
            labels.length === 2 &&
            labels.every((label) => label.scrollWidth <= label.clientWidth),
        ),
    )
    .toBe(true);

  await expect
    .poll(() =>
      controls.evaluate((element) => {
        const bottom = element.getBoundingClientRect().bottom;
        if (bottom > 48) window.scrollBy(0, bottom - 40);
        return bottom;
      }),
    )
    .toBeLessThanOrEqual(48);
  await expect(selected).toBeVisible();
  await expect(selected).toContainText('Northbridge');
  await expect(selected).toContainText('Westfield');
  await expect
    .poll(() =>
      selected
        .locator('.truncate')
        .evaluateAll(
          (labels) =>
            labels.length === 2 &&
            labels.every((label) => label.scrollWidth <= label.clientWidth),
        ),
    )
    .toBe(true);
  const header = page.getByRole('banner');
  await expect
    .poll(async () => {
      const top = (await selected.boundingBox())?.y ?? -100;
      const bottom = await header.evaluate(
        (element) => element.getBoundingClientRect().bottom,
      );
      return Math.abs(top - bottom);
    })
    .toBeLessThanOrEqual(1);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(selected).toBeHidden();

  await page.setViewportSize({ width: 1440, height: 720 });
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(selected).toBeHidden();

  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/compare?a=901');
  await expect(selected).toBeHidden();
});

test('leaves invalid or duplicate team parameters unselected', async ({ page }) => {
  await page.goto('/compare?a=901&b=901');
  await expect(page.getByRole('button', { name: firstNorthbridge })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Вторая команда', exact: true }),
  ).toBeVisible();

  await page.goto('/compare?a=invalid&b=999999');
  await expect(
    page.getByRole('button', { name: 'Первая команда', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Вторая команда', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Поменять команды местами' }),
  ).toBeDisabled();
});

test('shows favorites in the comparison controls, sticky header and matchup history', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'football-favorite-teams',
      JSON.stringify({ state: { teamIds: [901] }, version: 1 }),
    );
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/compare?a=901&b=902');
  const controls = page.getByRole('group', { name: 'Команды для сравнения' });
  const first = controls.getByRole('button', { name: firstNorthbridge });
  const second = controls.getByRole('button', { name: secondWestfield });
  await expect(first.locator('[data-favorite-team]')).toHaveCount(1);
  await expect(second.locator('[data-favorite-team]')).toHaveCount(0);

  await page.evaluate(() => window.scrollTo(0, 600));
  const selected = page.getByRole('group', { name: 'Выбранные команды' });
  await expect(selected).toBeVisible();
  await expect(selected.locator('[data-favorite-team]')).toHaveCount(1);
  await expect
    .poll(() =>
      selected
        .locator('.truncate')
        .evaluateAll(
          (labels) =>
            labels.length === 2 &&
            labels.every((label) => label.scrollWidth <= label.clientWidth),
        ),
    )
    .toBe(true);
  await page
    .getByRole('region', { name: 'Личные встречи' })
    .scrollIntoViewIfNeeded();
  await expect(
    page
      .getByRole('region', { name: 'Личные встречи' })
      .locator('a[href^="/matches/"]')
      .first()
      .locator('[data-favorite-team]'),
  ).toHaveCount(1);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
