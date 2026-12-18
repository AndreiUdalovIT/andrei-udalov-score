import { expect, test } from '@playwright/test';

const firstNorthbridge = 'Первая команда — Northbridge Athletic Football Club';
const secondWestfield = 'Вторая команда — Westfield United Football Club';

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
