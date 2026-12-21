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
  await expect(dialog.getByRole('option', { name: /АПЛ/ })).toBeVisible();
  expect(requests).toBe(1);
  await expect(dialog.getByRole('option', { name: /АПЛ/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await input.press('ArrowDown');
  await expect(dialog.getByRole('option', { name: /Ла Лига/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await input.press('ArrowUp');
  await expect(dialog.getByRole('option', { name: /АПЛ/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Meta+k');
  await expect(input).toBeFocused();
  await input.fill('NOR');
  await expect(dialog.getByRole('option', { name: /Northbridge/ })).toBeVisible();
  expect(requests).toBe(1);
  await input.press('Enter');
  await expect(page).toHaveURL('/teams/901');
  await expect(dialog).toBeHidden();

  await trigger.click();
  await input.fill('ЛЧ');
  await expect(dialog.getByRole('option', { name: /Лига чемпионов/ })).toBeVisible();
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
  await expect(dialog.getByRole('option', { name: /АПЛ/ })).toBeVisible();
});
