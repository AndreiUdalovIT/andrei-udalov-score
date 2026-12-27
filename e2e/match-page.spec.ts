import { expect, test } from '@playwright/test';

const matchPath = '/matches/900001';
const matchTitle =
  'Northbridge Athletic Football Club — Westfield United Football Club';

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
