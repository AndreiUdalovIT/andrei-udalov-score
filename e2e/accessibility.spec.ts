import { expect, test } from '@playwright/test';
import axe from 'axe-core';

const pages = [
  {
    name: 'home',
    path: '/?date=2026-09-10',
    ready: 'main a[href="/matches/900001"]',
  },
  { name: 'standings', path: '/leagues/pl', ready: 'main table' },
  { name: 'match', path: '/matches/900001', ready: 'main header h1' },
];

for (const colorScheme of ['light', 'dark'] as const) {
  for (const { name, path, ready } of pages) {
    test(`${name} passes axe in the ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await expect(page.locator(ready).first()).toBeVisible();
      await expect(page.locator('html')).toHaveClass(
        new RegExp(`\\b${colorScheme}\\b`),
      );
      await page.evaluate(async () => {
        await document.fonts.ready;
      });

      await page.addScriptTag({ content: axe.source });
      const violations = await page.evaluate(async () => {
        const { axe: engine } = window as typeof window & { axe: typeof axe };
        const { violations } = await engine.run({
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
          },
        });
        return violations.map(({ id, nodes }) => ({
          rule: id,
          targets: nodes.map(({ target }) => target),
        }));
      });

      expect(violations).toEqual([]);
    });
  }
}

test('respects reduced motion in the calendar and restores keyboard focus', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/calendar?date=2026-09-10');
  const trigger = page.getByRole('button', { name: 'Выбрать дату', exact: true });
  const calendar = page.getByRole('dialog', { name: 'Выбор даты' });

  await trigger.press('Enter');
  await expect(calendar).toBeVisible();
  await expect(calendar).toHaveCSS('animation-name', 'none');
  await expect(
    calendar.getByRole('button', { name: 'Предыдущий месяц' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(calendar).toBeHidden();
  await expect(trigger).toBeFocused();

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await trigger.press('Enter');
  await expect(calendar).toHaveCSS('animation-name', 'enter');
});

test('stops pulsing loading placeholders when reduced motion is enabled', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/dev/kit');
  const placeholder = page.locator('[data-slot="skeleton"]').first();
  await expect(placeholder).toHaveCSS('animation-name', 'pulse');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(placeholder).toHaveCSS('animation-name', 'none');
});
