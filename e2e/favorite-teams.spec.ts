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
  await expect(list.getByRole('link')).toHaveText(['Westfield', 'Northbridge']);
  await page.getByRole('button', { name: 'Поиск команд и лиг' }).click();
  const search = page.getByRole('dialog', { name: 'Поиск команд и лиг' });
  await expect(search.getByRole('option', { name: /^АПЛ/ })).toBeVisible();
  expect(indexRequests).toBe(1);
  await search.getByRole('button', { name: 'Закрыть поиск' }).click();

  await page.reload();
  await expect(list.getByRole('link')).toHaveText(['Westfield', 'Northbridge']);

  const edit = section.getByRole('button', { name: 'Изменить команды' });
  await edit.click();
  await expect(westfield).toBeChecked();
  await expect(northbridge).toBeChecked();
  await picker.getByRole('button', { name: 'Сбросить' }).click();
  await expect(picker.getByText('Выбрано: 0')).toBeVisible();
  await picker.getByRole('button', { name: 'Закрыть выбор команд' }).click();
  await expect(list.getByRole('link')).toHaveText(['Westfield', 'Northbridge']);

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
  await expect(list.getByRole('link')).toHaveText(['Northbridge']);

  await section.getByRole('button', { name: 'Изменить команды' }).click();
  const picker = page.getByRole('dialog', { name: 'Выбрать команды' });
  await picker.getByRole('checkbox', { name: /Westfield/ }).check();
  await picker.getByRole('checkbox', { name: /Eastlake/ }).check();
  await picker.getByRole('button', { name: 'Сохранить' }).click();
  await expect(list.getByRole('link')).toHaveText([
    'Northbridge',
    'Westfield',
    'Eastlake',
  ]);

  await list.getByRole('button', { name: 'Избранное: Westfield' }).click();
  await expect(list.getByRole('link')).toHaveText(['Northbridge', 'Eastlake']);
  const toast = page
    .getByRole('listitem')
    .filter({ hasText: '«Westfield» убран из избранного' });
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: 'Вернуть' }).click();
  await expect(list.getByRole('link')).toHaveText([
    'Northbridge',
    'Westfield',
    'Eastlake',
  ]);
  await page.reload();
  await expect(list.getByRole('link')).toHaveText([
    'Northbridge',
    'Westfield',
    'Eastlake',
  ]);

  await page.goto('/teams/901');
  await expect(star).toHaveAttribute('aria-pressed', 'true');
  await star.click();
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  const profileToast = page
    .getByRole('listitem')
    .filter({ hasText: '«Northbridge» убран из избранного' });
  await profileToast.getByRole('button', { name: 'Вернуть' }).click();
  await expect(star).toHaveAttribute('aria-pressed', 'true');
});
