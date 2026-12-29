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
