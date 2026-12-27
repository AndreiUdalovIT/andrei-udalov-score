import { expect, test } from '@playwright/test';

const matchPath = '/matches/900001';
const matchTitle =
  'Northbridge Athletic Football Club — Westfield United Football Club';

test('exposes canonical and share metadata for a match with long club names', async ({
  page,
  request,
}) => {
  await page.goto(`${matchPath}?utm_source=share`);
  await expect(page).toHaveTitle(`${matchTitle} · Udalov Score`);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    `https://andrei-udalov-score.vercel.app${matchPath}`,
  );
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'Premier League. Предматчевый прогноз, форма команд и очные встречи.',
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    'content',
    matchTitle,
  );

  const image = page.locator('meta[property="og:image"]');
  await expect(image).toHaveAttribute('content', /^https?:/);
  const imageUrl = new URL((await image.getAttribute('content')) ?? '', page.url());
  expect(imageUrl.pathname).toContain(`${matchPath}/opengraph-image`);
  const crawler = await request.get(matchPath, {
    headers: { 'user-agent': 'TelegramBot (like TwitterBot)' },
  });
  const head = (await crawler.text()).split('</head>', 1)[0];
  expect(head).toContain('property="og:image"');
  expect(head).toContain(imageUrl.pathname);

  const response = await request.get(imageUrl.pathname + imageUrl.search);
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toBe('image/png');

  const png = await response.body();
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(png.readUInt32BE(16)).toBe(1200);
  expect(png.readUInt32BE(20)).toBe(630);
});

test('opens the methodology directly from a saved match forecast', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/matches/900110');
  const forecast = page.getByRole('region', { name: 'Предматчевый прогноз' });
  await forecast.getByText('Как рассчитан прогноз').click();
  await forecast.getByRole('link', { name: 'Как работает модель' }).click();
  await expect(page).toHaveURL('/predictions?tab=method#model-pipeline');
  await expect(
    page.getByRole('heading', { name: 'Как устроена модель' }),
  ).toBeInViewport();
});

test('opens a match from the home feed through its league and supports going back', async ({
  page,
}) => {
  await page.goto('/?date=2026-09-10');

  const leagueFeed = page.getByRole('region', { name: 'АПЛ' });
  await expect(leagueFeed.locator(`a[href="${matchPath}"]`)).toBeVisible();
  await leagueFeed.locator('a[href="/leagues/pl"]').click();
  await expect(page).toHaveURL('/leagues/pl');

  const leagueTabs = page.getByRole('navigation', { name: 'Вкладки лиги' });
  await leagueTabs.getByRole('link', { name: 'Матчи', exact: true }).click();
  await expect(page).toHaveURL('/leagues/pl?tab=matches');

  const matchLink = page.locator(`a[href="${matchPath}"]:visible`);
  await expect(matchLink).toContainText('Northbridge');
  await matchLink.click();
  await expect(page).toHaveURL(matchPath);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(matchTitle);
  await expect(page).toHaveTitle(`${matchTitle} · Udalov Score`);
  await expect(page.getByText(/^Счёт\s+2 : 1$/)).toBeVisible();
  await expect(page.getByText('Прогноз для этого матча недоступен')).toBeVisible();
  await expect(
    page.getByText('Для этой встречи нет сохранённого предматчевого прогноза.'),
  ).toBeVisible();

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);

  await page.goBack();
  await expect(page).toHaveURL('/leagues/pl?tab=matches');
  await expect(matchLink).toBeVisible();
});

test('marks favorite clubs in the match header and team standings', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'football-favorite-teams',
      JSON.stringify({ state: { teamIds: [901] }, version: 1 }),
    );
  });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(matchPath);
  const matchHeader = page.locator('main header').first();
  await expect(
    matchHeader.locator('a[href="/teams/901"] [data-favorite-team]'),
  ).toHaveCount(1);
  await expect(
    matchHeader.locator('a[href="/teams/902"] [data-favorite-team]'),
  ).toHaveCount(0);
  const table = page.getByRole('table', { name: 'Команды в таблице' });
  await expect(
    table.getByRole('row', { name: /Northbridge/ }).locator('[data-favorite-team]'),
  ).toHaveCount(1);
  await expect(
    table.getByRole('row', { name: /Westfield/ }).locator('[data-favorite-team]'),
  ).toHaveCount(0);
  const form = page.getByRole('region', { name: 'Форма команд' });
  await expect(
    form
      .getByRole('heading', { name: /Northbridge/ })
      .locator('[data-favorite-team]'),
  ).toHaveCount(1);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
