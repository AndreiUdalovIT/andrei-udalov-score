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
      if (name === 'home') {
        // Wait for the picker to hydrate and finish its disabled opacity transition.
        const teamPicker = page.getByRole('button', { name: 'Выбрать команды' });
        await expect(teamPicker).toBeEnabled();
        await expect(teamPicker).toHaveCSS('opacity', '1');
      }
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

test('keeps focus at the ends of the chart and uses 44px touch targets', async ({
  page,
  hasTouch,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/compare?a=901&b=902');
  const chart = page.getByRole('region', { name: 'Место по турам' });
  const previous = chart.getByRole('button', { name: 'Предыдущий тур на графике' });
  const next = chart.getByRole('button', { name: 'Следующий тур на графике' });

  await expect(chart.getByLabel('Значения за тур 3')).toBeVisible();
  for (const button of [previous, next]) {
    await expect(button).toHaveCSS('width', '44px');
    await expect(button).toHaveCSS('height', '44px');
  }
  await expect(next).toBeDisabled();

  if (hasTouch) {
    await previous.tap();
  } else {
    await previous.press('Enter');
  }
  await expect(chart.getByLabel('Значения за тур 2')).toBeVisible();
  await previous.press('Enter');
  const firstRound = chart.getByLabel('Значения за тур 1');
  await expect(firstRound.getByText('8', { exact: true })).toBeVisible();
  await expect(previous).toBeDisabled();
  await expect(previous).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(firstRound).toBeVisible();

  await next.press('Space');
  await expect(chart.getByLabel('Значения за тур 2')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(chart.getByLabel('Значения за тур 3')).toBeVisible();
  await expect(next).toBeDisabled();
  await expect(next).toBeFocused();
});
