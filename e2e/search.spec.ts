import { expect, test } from '@playwright/test';

import type { SearchIndex } from '../src/lib/football/search-index';

test('loads the searchable club and competition index from the public endpoint', async ({
  request,
}) => {
  const response = await request.get('/api/search');
  expect(response.ok()).toBe(true);
  const index: SearchIndex = await response.json();

  expect(index.competitions.map(({ code }) => code)).toEqual([
    'PL',
    'PD',
    'BL1',
    'SA',
    'FL1',
    'CL',
  ]);
  expect(index.teams.find(({ id }) => id === 901)).toMatchObject({
    shortName: 'Northbridge',
    tla: 'NOR',
    competitions: ['PL', 'CL'],
  });
  expect(index.teams.find(({ id }) => id === 904)).toMatchObject({
    shortName: 'Hillcrest',
    competitions: [],
  });
});

test('opens with keyboard shortcuts and navigates to a ranked team and league', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let requests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/search') requests++;
  });
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Поиск команд и лиг' });
  await expect(trigger).toBeVisible();
  expect(requests).toBe(0);
  await trigger.focus();
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Поиск команд и лиг' });
  const input = dialog.getByRole('combobox', { name: 'Поиск команды или лиги' });
  await expect(input).toBeFocused();
  await expect(dialog.getByRole('option', { name: /^АПЛ/ })).toBeVisible();
  expect(requests).toBe(1);
  await expect(dialog.getByRole('option', { name: /^АПЛ/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await input.press('ArrowDown');
  await expect(
    dialog.getByRole('option', { name: 'Действия · АПЛ' }),
  ).toHaveAttribute('aria-selected', 'true');
  await input.press('ArrowDown');
  await expect(dialog.getByRole('option', { name: /^Ла Лига/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await input.press('ArrowUp');
  await input.press('ArrowUp');
  await expect(dialog.getByRole('option', { name: /^АПЛ/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Meta+k');
  await expect(input).toBeFocused();
  await input.fill('NOR');
  await expect(dialog.getByRole('option', { name: /^Northbridge/ })).toBeVisible();
  expect(requests).toBe(1);
  await input.press('Enter');
  await expect(page).toHaveURL('/teams/901');
  await expect(dialog).toBeHidden();

  await trigger.click();
  await input.fill('ЛЧ');
  await expect(
    dialog.getByRole('option', { name: /^Лига чемпионов/ }),
  ).toBeVisible();
  await input.press('Enter');
  await expect(page).toHaveURL('/leagues/cl');
  await expect(dialog).toBeHidden();
});

test('opens fullscreen on mobile and shows an empty search result', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 720 });
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Поиск команд и лиг' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Поиск команд и лиг' });
  const input = dialog.getByRole('combobox', { name: 'Поиск команды или лиги' });
  await expect(input).toBeFocused();
  await expect
    .poll(async () => {
      const box = await dialog.boundingBox();
      if (!box) return Infinity;
      return Math.max(
        Math.abs(box.x),
        Math.abs(box.y),
        Math.abs(box.width - 375),
        Math.abs(box.height - 720),
      );
    })
    .toBeLessThanOrEqual(1);
  await input.fill('missing club');
  await expect(dialog.getByText('Ничего не найдено')).toBeVisible();
  await dialog.getByRole('button', { name: 'Закрыть поиск' }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('retries search when its index is unavailable', async ({ page }) => {
  await page.route('**/api/search', (route) =>
    route.fulfill({ status: 503, json: { error: 'unavailable' } }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Поиск команд и лиг' }).click();
  const dialog = page.getByRole('dialog', { name: 'Поиск команд и лиг' });
  await expect(dialog.getByRole('alert')).toHaveText('Не удалось загрузить поиск');
  await page.unroute('**/api/search');
  await dialog.getByRole('button', { name: 'Повторить' }).click();
  await expect(dialog.getByRole('option', { name: /^АПЛ/ })).toBeVisible();
});

test('restores recent searches after reload, deduplicates results and clears history', async ({
  page,
}) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Поиск команд и лиг' });
  const dialog = page.getByRole('dialog', { name: 'Поиск команд и лиг' });
  const input = dialog.getByRole('combobox', { name: 'Поиск команды или лиги' });

  await trigger.click();
  await input.fill('NOR');
  await dialog.getByRole('option', { name: /^Northbridge/ }).click();
  await expect(page).toHaveURL('/teams/901');
  await trigger.click();
  await dialog.getByRole('option', { name: /^АПЛ/ }).click();
  await expect(page).toHaveURL('/leagues/pl');

  await page.reload();
  await trigger.click();
  const recent = dialog.getByRole('group', { name: 'Недавние' });
  const popular = dialog.getByRole('group', { name: 'Популярные турниры' });
  await expect(recent.getByRole('option').nth(0)).toContainText('АПЛ');
  await expect(recent.getByRole('option').nth(2)).toContainText('Northbridge');
  await expect(popular.getByRole('option', { name: /^АПЛ/ })).toHaveCount(0);

  await recent.getByRole('option', { name: /^Northbridge/ }).click();
  await expect(page).toHaveURL('/teams/901');
  await trigger.click();
  await expect(recent.getByRole('option').nth(0)).toContainText('Northbridge');
  await expect(recent.getByRole('option', { name: /^Northbridge/ })).toHaveCount(1);

  await recent.getByRole('option', { name: 'Очистить историю' }).click();
  await expect(recent).toHaveCount(0);
  await expect(popular.getByRole('option')).toHaveCount(12);
  await page.reload();
  await trigger.click();
  await expect(popular.getByRole('option')).toHaveCount(12);
  await expect(recent).toHaveCount(0);
});

test('opens contextual actions for clubs and competitions with keyboard and touch targets', async ({
  page,
}) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Поиск команд и лиг' });
  const dialog = page.getByRole('dialog', { name: 'Поиск команд и лиг' });
  const input = dialog.getByRole('combobox', { name: 'Поиск команды или лиги' });

  await trigger.click();
  await input.fill('NOR');
  const club = dialog.getByRole('option', { name: /^Northbridge/ });
  await expect(club).toHaveAttribute('aria-selected', 'true');
  await input.press('ArrowDown');
  await expect(
    dialog.getByRole('option', { name: 'Действия · Northbridge' }),
  ).toHaveAttribute('aria-selected', 'true');
  await input.press('Enter');
  const clubActions = dialog.getByRole('group', { name: 'Действия · Northbridge' });
  await expect(clubActions.getByRole('option', { name: 'Матчи' })).toBeVisible();
  await clubActions.getByRole('option', { name: 'К результатам' }).click();
  await expect(club).toBeVisible();
  await expect(input).toHaveValue('NOR');
  await expect(input).toBeFocused();
  await dialog.getByRole('option', { name: 'Действия · Northbridge' }).click();
  await clubActions.getByRole('option', { name: 'Сравнить с…' }).click();
  await expect(page).toHaveURL('/compare?a=901');

  await trigger.click();
  await input.fill('NOR');
  await dialog.getByRole('option', { name: 'Действия · Northbridge' }).click();
  await clubActions.getByRole('option', { name: 'Матчи' }).click();
  await expect(page).toHaveURL('/teams/901?tab=matches');

  await trigger.click();
  await input.fill('ЛЧ');
  await dialog.getByRole('option', { name: 'Действия · Лига чемпионов' }).click();
  const leagueActions = dialog.getByRole('group', {
    name: 'Действия · Лига чемпионов',
  });
  await expect(
    leagueActions.getByRole('option', { name: 'Прогноз турнира' }),
  ).toBeVisible();
  await expect(leagueActions.getByRole('option', { name: 'Графики' })).toHaveCount(
    0,
  );
  await leagueActions.getByRole('option', { name: 'Сетка' }).click();
  await expect(page).toHaveURL('/leagues/cl?tab=bracket');

  await trigger.click();
  await input.fill('АПЛ');
  await dialog.getByRole('option', { name: 'Действия · АПЛ' }).click();
  const domesticActions = dialog.getByRole('group', { name: 'Действия · АПЛ' });
  await expect(
    domesticActions.getByRole('option', { name: 'Графики' }),
  ).toBeVisible();
  await expect(domesticActions.getByRole('option', { name: 'Сетка' })).toHaveCount(
    0,
  );
  await domesticActions.getByRole('option', { name: 'Прогноз сезона' }).click();
  await expect(page).toHaveURL('/leagues/pl?tab=forecast');
});

test('adds and restores favorites from search actions and explains guest storage', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/');
  const section = page.getByRole('region', { name: 'Мои команды' });
  await expect(
    section.getByText('Избранное сохраняется в этом браузере.', { exact: false }),
  ).toBeVisible();
  const trigger = page.getByRole('button', { name: 'Поиск команд и лиг' });
  const dialog = page.getByRole('dialog', { name: 'Поиск команд и лиг' });
  const input = dialog.getByRole('combobox', { name: 'Поиск команды или лиги' });
  const club = dialog.getByRole('option', { name: /^Northbridge/ });
  const clubActions = dialog.getByRole('group', { name: 'Действия · Northbridge' });

  await trigger.click();
  await input.fill('NOR');
  await expect(club.locator('[data-favorite-team]')).toHaveCount(0);
  await dialog.getByRole('option', { name: 'Действия · Northbridge' }).click();
  await clubActions.getByRole('option', { name: 'Добавить в избранное' }).click();
  await expect(dialog).toBeHidden();
  await expect(section.getByRole('heading', { name: 'Northbridge' })).toBeVisible();

  await trigger.click();
  await input.fill('NOR');
  await expect(club.locator('[data-favorite-team]')).toHaveCount(1);
  await dialog.getByRole('option', { name: 'Действия · Northbridge' }).click();
  await clubActions.getByRole('option', { name: 'Убрать из избранного' }).click();
  await expect(dialog).toBeHidden();
  await expect(section.getByRole('heading', { name: 'Northbridge' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Вернуть' }).click();
  await expect(section.getByRole('heading', { name: 'Northbridge' })).toBeVisible();
  await page.reload();
  await expect(section.getByRole('heading', { name: 'Northbridge' })).toBeVisible();

  await section.getByRole('button', { name: 'Вход в аккаунт' }).click();
  const authDialog = page.getByRole('dialog', { name: 'Войти в аккаунт' });
  await expect(authDialog).toBeVisible();
  await authDialog.getByRole('link', { name: 'Настройки профиля' }).click();
  await expect(page).toHaveURL('/profile');
  await expect(page.getByText('Гостевой режим', { exact: true })).toBeVisible();
  await expect(
    page.getByText(/При очистке данных сайта список сбросится/),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Мои команды', exact: true }).click();
  await expect(page).toHaveURL('/#favorite-teams');
  await expect(section.getByRole('heading', { name: 'Northbridge' })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
