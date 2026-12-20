import { expect, test } from '@playwright/test';

test('prediction tabs preserve the selected section in the URL and browser history', async ({
  page,
}) => {
  await page.goto('/predictions');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Прогнозы');
  const navigation = page.getByRole('navigation', { name: 'Разделы прогнозов' });

  await expect(
    navigation.getByRole('link', { name: 'Ближайшие матчи' }),
  ).toHaveAttribute('aria-current', 'page');

  for (const [tab, label] of [
    ['season', 'Прогноз сезона'],
    ['accuracy', 'Точность модели'],
    ['method', 'Методология'],
  ]) {
    const link = navigation.getByRole('link', { name: label });
    await link.click();
    await expect(page).toHaveURL(`/predictions?tab=${tab}`);
    await expect(link).toHaveAttribute('aria-current', 'page');
    await expect(navigation.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(page.getByRole('region', { name: label })).toBeVisible();
  }

  await page.reload();
  await expect(
    navigation.getByRole('link', { name: 'Методология' }),
  ).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(page).toHaveURL('/predictions?tab=accuracy');
  await expect(
    navigation.getByRole('link', { name: 'Точность модели' }),
  ).toHaveAttribute('aria-current', 'page');
});

test('defaults to upcoming matches for invalid and repeated tab parameters', async ({
  page,
}) => {
  for (const query of ['?tab=unknown', '?tab=season&tab=method']) {
    await page.goto(`/predictions${query}`);
    const navigation = page.getByRole('navigation', { name: 'Разделы прогнозов' });
    await expect(
      navigation.getByRole('link', { name: 'Ближайшие матчи' }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(
      page.getByRole('region', { name: 'Ближайшие матчи' }),
    ).toBeVisible();
  }
});

test('keeps all prediction tabs accessible at 320 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/predictions?tab=method');
  const navigation = page.getByRole('navigation', { name: 'Разделы прогнозов' });
  await expect(navigation.getByRole('link')).toHaveCount(4);
  for (const link of await navigation.getByRole('link').all()) {
    await expect(link).toBeInViewport();
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
