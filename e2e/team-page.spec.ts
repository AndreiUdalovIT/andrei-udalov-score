import { expect, test } from '@playwright/test';

test('shows a stored club name in the page and browser title', async ({ page }) => {
  const name = 'Northbridge Athletic Football Club';
  await page.goto('/teams/901');

  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page).toHaveTitle(`${name} · Udalov Score`);
});

for (const id of ['invalid', '999999999']) {
  test(`shows a not-found page for team ID ${id}`, async ({ page }) => {
    await page.goto(`/teams/${id}`);

    await expect(
      page.getByRole('heading', { level: 1, name: 'Страница не найдена' }),
    ).toBeVisible();
    await expect(
      page.locator('meta[name="robots"][content="noindex"]').first(),
    ).toBeAttached();
  });
}

test('shows only current competitions with their saved standings', async ({
  page,
}) => {
  await page.goto('/teams/901');

  const overview = page.getByRole('region', { name: 'Турниры' });
  const domesticLeague = overview.getByRole('link', { name: /АПЛ/ });
  await expect(domesticLeague).toHaveAttribute('href', '/leagues/pl');
  await expect(domesticLeague.locator('dd')).toHaveText(['3', '9']);
  await expect(
    overview.getByRole('link', { name: /Лига чемпионов/ }),
  ).toHaveAttribute('href', '/leagues/cl');
  await expect(overview.getByText('Таблица пока недоступна')).toBeVisible();
  await expect(overview.getByRole('link', { name: /Лига 1/ })).toHaveCount(0);
});

test('opens the squad from the URL and follows browser history between sections', async ({
  page,
}) => {
  await page.goto('/teams/901?tab=squad');
  const sections = page.getByRole('navigation', { name: 'Вкладки команды' });
  await expect(sections.getByRole('link', { name: 'Состав' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  const goalkeeper = page
    .getByRole('list', { name: 'Вратари' })
    .getByRole('listitem');
  await expect(goalkeeper).toContainText('Robin Carter');
  await expect(goalkeeper).toContainText(/Возраст\s*\d+/);
  const positionUnknown = page.getByRole('list', { name: 'Позиция не указана' });
  await expect(positionUnknown).toContainText('Sam Morgan');
  await expect(positionUnknown.getByText('—')).toBeVisible();

  await sections.getByRole('link', { name: 'Обзор' }).click();
  await expect(page).toHaveURL(/\?tab=overview$/);
  await expect(page.getByRole('heading', { name: 'Турниры' })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\?tab=squad$/);
  await expect(goalkeeper).toBeVisible();
});

test('defaults to the overview for an unrecognized tab', async ({ page }) => {
  await page.goto('/teams/901?tab=unknown');
  await expect(page.getByRole('link', { name: 'Обзор' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('heading', { name: 'Турниры' })).toBeVisible();
});
