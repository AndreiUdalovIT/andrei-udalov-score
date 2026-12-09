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
