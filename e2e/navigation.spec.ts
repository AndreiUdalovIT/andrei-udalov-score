import { expect, test } from '@playwright/test';

import {
  browserTimeZoneCookie,
  shiftCalendarDay,
} from '../src/lib/football/calendar-day';

test('sections navigate, highlight the current route and support browser history', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Udalov Score');

  const navigation = page.getByRole('navigation', { name: 'Разделы' });
  const leagues = navigation.getByRole('link', { name: 'Лиги', exact: true });
  await leagues.click();
  await expect(page).toHaveURL('/leagues/pl');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('АПЛ');
  await expect(leagues).toHaveAttribute('aria-current', 'page');

  const calendar = navigation.getByRole('link', { name: 'Календарь', exact: true });
  await calendar.click();
  await expect(page).toHaveURL('/calendar');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Календарь');
  await expect(calendar).toHaveAttribute('aria-current', 'page');

  await page.goBack();
  await expect(page).toHaveURL('/leagues/pl');
  await expect(leagues).toHaveAttribute('aria-current', 'page');
  await expect(navigation.locator('[aria-current="page"]')).toHaveCount(1);
});

test('the match date strip keeps its two-week range, scroll position on click and navigation history', async ({
  baseURL,
  context,
  page,
  timezoneId,
}) => {
  await context.addCookies([
    { name: browserTimeZoneCookie, value: timezoneId ?? 'UTC', url: baseURL },
  ]);
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/');
  const days = page.getByRole('navigation', { name: 'Даты матчей' });
  const strip = days.getByRole('group', { name: 'Лента дат' });
  const dates = strip.locator('time');
  const selected = days.locator('[aria-current="date"] time');
  const calendar = days.getByRole('link', { name: 'Весь календарь' });
  const today = await selected.evaluate((time: HTMLTimeElement) => time.dateTime);
  const firstDay = shiftCalendarDay(today, -14);
  const lastDay = shiftCalendarDay(today, 14);
  const initialLabels = [-2, -1, 0, 1, 2].map((offset) => {
    const date = shiftCalendarDay(today, offset);
    return `${date.slice(8)}.${date.slice(5, 7)}`;
  });

  await expect(dates.first()).toHaveAttribute('datetime', firstDay);
  await expect(dates.last()).toHaveAttribute('datetime', lastDay);
  await expect
    .poll(() =>
      strip.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        return Array.from(element.querySelectorAll('time'))
          .filter((time) => {
            const { left, right } = time.getBoundingClientRect();
            return left >= bounds.left && right <= bounds.right;
          })
          .map((time) => time.innerText);
      }),
    )
    .toEqual(initialLabels);
  const dateOverflows = await days.locator('a:has(time)').evaluateAll((links) =>
    links.some((link) => {
      const time = link.querySelector('time');
      return (
        time !== null &&
        time.getBoundingClientRect().width > link.getBoundingClientRect().width
      );
    }),
  );
  expect(dateOverflows).toBe(false);

  await strip.evaluate((element) => {
    element.scrollLeft -= element.clientWidth;
  });
  const earlierDay = shiftCalendarDay(today, -4);
  const earlierLink = strip.locator(`a[href="/?date=${earlierDay}"]`);
  await expect(earlierLink).toBeInViewport({ ratio: 1 });
  const offsetBeforeClick = await strip.evaluate((element) => element.scrollLeft);
  await earlierLink.click();
  await expect(page).toHaveURL(`/?date=${earlierDay}`);
  await expect(selected).toHaveAttribute('datetime', earlierDay);
  await expect
    .poll(() => strip.evaluate((element) => element.scrollLeft))
    .toBeCloseTo(offsetBeforeClick, 0);

  await strip.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
  });
  await expect(dates.last()).toBeInViewport();
  await expect(page).toHaveURL(`/?date=${earlierDay}`);
  await expect(calendar).toHaveAttribute('href', `/calendar?date=${earlierDay}`);

  await dates.last().click();
  await expect(page).toHaveURL(`/?date=${lastDay}`);
  await expect(selected).toHaveAttribute('datetime', lastDay);
  await expect(selected).toBeInViewport();
  await expect(calendar).toHaveAttribute('href', `/calendar?date=${lastDay}`);
  await expect(dates.first()).toHaveAttribute('datetime', firstDay);
  await expect(dates.last()).toHaveAttribute('datetime', lastDay);

  await page.goBack();
  await expect(page).toHaveURL(`/?date=${earlierDay}`);
  await expect(selected).toHaveAttribute('datetime', earlierDay);
  await expect(selected).toBeInViewport();
});

test('desktop match date arrows scroll a page without selecting a date', async ({
  baseURL,
  context,
  page,
  timezoneId,
}) => {
  await context.addCookies([
    { name: browserTimeZoneCookie, value: timezoneId ?? 'UTC', url: baseURL },
  ]);
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto('/');
  const days = page.getByRole('navigation', { name: 'Даты матчей' });
  const strip = days.getByRole('group', { name: 'Лента дат' });
  const selected = strip.locator('[aria-current="date"] time');
  const previous = days.getByRole('button', { name: 'Предыдущие даты' });
  const next = days.getByRole('button', { name: 'Следующие даты' });
  const today = await selected.evaluate((time: HTMLTimeElement) => time.dateTime);

  await expect(strip).toHaveCSS('scrollbar-width', 'none');
  await expect(previous).toBeEnabled();
  await expect(next).toBeEnabled();
  const start = await strip.evaluate((element) => element.scrollLeft);
  await next.click();
  await expect
    .poll(() =>
      strip.evaluate(
        (element, offset) => (element.scrollLeft - offset) / element.clientWidth,
        start,
      ),
    )
    .toBeCloseTo(1, 2);
  await expect(
    strip.locator(`time[datetime="${shiftCalendarDay(today, 5)}"]`),
  ).toBeInViewport();
  await expect(page).toHaveURL('/');
  await expect(selected).toHaveAttribute('datetime', today);

  await previous.click();
  await expect
    .poll(() => strip.evaluate((element) => element.scrollLeft))
    .toBeCloseTo(start, 0);

  await strip.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
  });
  await expect(next).toBeDisabled();
  await expect(previous).toBeEnabled();

  await strip.evaluate((element) => {
    element.scrollLeft = 0;
  });
  await expect(previous).toBeDisabled();
  await expect(next).toBeEnabled();

  await page.setViewportSize({ width: 320, height: 900 });
  await expect(previous).toBeHidden();
  await expect(next).toBeHidden();
});

test('a direct leagues link redirects to the default league', async ({ page }) => {
  await page.goto('/leagues');
  await expect(page).toHaveURL('/leagues/pl');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('АПЛ');
});

test('the leagues section reopens the last visited league', async ({
  context,
  page,
}) => {
  await page.goto('/calendar');
  const navigation = page.getByRole('navigation', { name: 'Разделы', exact: true });
  const leagues = navigation.getByRole('link', { name: 'Лиги', exact: true });
  await leagues.click();
  await expect(page).toHaveURL('/leagues/pl');

  await page.getByRole('button', { name: 'АПЛ' }).click();
  await page.getByRole('menuitem', { name: 'Серия А' }).click();
  await expect(page).toHaveURL('/leagues/sa');
  await expect
    .poll(async () => {
      const cookies = await context.cookies(new URL('/leagues', page.url()).href);
      return cookies.find(({ name }) => name === 'football-last-league')?.value;
    })
    .toBe('sa');

  await navigation.getByRole('link', { name: 'Календарь', exact: true }).click();
  await expect(page).toHaveURL('/calendar');
  await leagues.click();
  await expect(page).toHaveURL('/leagues/sa');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Серия А' }),
  ).toBeVisible();

  await page.goto('/leagues');
  await expect(page).toHaveURL('/leagues/sa');
});

test('the leagues section ignores a saved competition outside the site list', async ({
  baseURL,
  context,
  page,
}) => {
  await context.addCookies([
    { name: 'football-last-league', value: 'elc', url: baseURL },
  ]);

  await page.goto('/leagues');
  await expect(page).toHaveURL('/leagues/pl');
});

test('league navigation keeps supported tabs in the URL and browser history', async ({
  page,
}) => {
  await page.goto('/leagues/pl');
  const tabs = page.getByRole('navigation', { name: 'Вкладки лиги' });
  await expect(tabs.locator('[aria-current="page"]')).toHaveText('Таблица');
  await expect(
    page.getByRole('heading', { level: 2, name: 'Таблица' }),
  ).toBeVisible();

  await tabs.getByRole('link', { name: 'Прогноз сезона' }).click();
  await expect(page).toHaveURL('/leagues/pl?tab=forecast');
  await expect(
    page.getByRole('heading', { level: 2, name: 'Прогноз сезона' }),
  ).toBeVisible();

  await tabs.getByRole('link', { name: 'Матчи' }).click();
  await expect(page).toHaveURL('/leagues/pl?tab=matches');
  await expect(tabs.locator('[aria-current="page"]')).toHaveText('Матчи');

  const leaguePicker = page.getByRole('button', { name: 'АПЛ' });
  await leaguePicker.press('Enter');
  const leagues = page.getByRole('menu', { name: 'АПЛ' });
  await expect(leagues.getByRole('menuitem')).toHaveCount(6);
  await expect(leagues.locator('[aria-current="page"]')).toHaveText('АПЛ');
  await leagues.getByRole('menuitem', { name: 'Серия А' }).click();
  await expect(page).toHaveURL('/leagues/sa?tab=matches');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Серия А' }),
  ).toBeVisible();
  await expect(tabs.locator('[aria-current="page"]')).toHaveText('Матчи');

  await page.goBack();
  await expect(page).toHaveURL('/leagues/pl?tab=matches');
  await expect(tabs.locator('[aria-current="page"]')).toHaveText('Матчи');
});

test('league venue selection follows the URL and browser history', async ({
  page,
}) => {
  await page.goto('/leagues/pl');
  const venues = page.getByRole('radiogroup', { name: 'Матчи в таблице' });
  const all = venues.getByRole('radio', { name: 'Все' });
  const home = venues.getByRole('radio', { name: 'Дома' });
  const away = venues.getByRole('radio', { name: 'В гостях' });
  await expect(all).toBeChecked();
  await home.click();
  await expect(page).toHaveURL('/leagues/pl?tab=table&venue=home');
  await expect(home).toBeChecked();

  await home.focus();
  await page.keyboard.down('ArrowRight');
  await expect(page).toHaveURL('/leagues/pl?tab=table&venue=away');
  await page.keyboard.up('ArrowRight');
  await expect(away).toBeChecked();
  await page.goBack();
  await expect(home).toBeChecked();

  await page.getByRole('button', { name: 'АПЛ' }).click();
  await page.getByRole('menuitem', { name: 'Серия А' }).click();
  await expect(page).toHaveURL('/leagues/sa?tab=table&venue=home');
  await expect(home).toBeChecked();

  await all.click();
  await expect(page).toHaveURL('/leagues/sa?tab=table');
  await expect(all).toBeChecked();

  for (const venue of ['home&venue=away', 'unknown']) {
    await page.goto(`/leagues/sa?venue=${venue}`);
    await expect(all).toBeChecked();
  }
});

test('league navigation falls back for invalid or unsupported tabs', async ({
  page,
}) => {
  const tabs = page.getByRole('navigation', { name: 'Вкладки лиги' });

  for (const query of ['tab=unknown', 'tab=table&tab=matches', 'tab=charts']) {
    await page.goto(`/leagues/cl?${query}`);
    await expect(tabs.locator('[aria-current="page"]')).toHaveText('Таблица');
  }
  await expect(tabs.getByRole('link', { name: 'Графики' })).toHaveCount(0);
  await expect(tabs.getByRole('link', { name: 'Сетка' })).toBeVisible();

  await page.goto('/leagues/pl?tab=charts');
  await page.getByRole('button', { name: 'АПЛ' }).click();
  await page.getByRole('menuitem', { name: 'Лига чемпионов' }).click();
  await expect(page).toHaveURL('/leagues/cl');
  await expect(tabs.locator('[aria-current="page"]')).toHaveText('Таблица');
});

test('an unknown URL returns 404 and offers a way home', async ({ page }) => {
  const response = await page.goto('/this-page-does-not-exist');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Страница не найдена',
  );
  await page.getByRole('link', { name: 'На главную', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Udalov Score');
});

for (const { url, title, link, href } of [
  {
    url: '/teams/2147483647',
    title: 'Команда не найдена',
    link: 'К лигам',
    href: '/leagues',
  },
  {
    url: '/matches/2147483647',
    title: 'Матч не найден',
    link: 'Календарь матчей',
    href: '/calendar',
  },
]) {
  test(`${url} offers search and a route to continue`, async ({ page }) => {
    await page.goto(url);
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(
      page.locator('meta[name="robots"][content*="noindex"]').first(),
    ).toBeAttached();
    await expect(main.getByRole('link', { name: link })).toHaveAttribute(
      'href',
      href,
    );
    await expect(main.getByRole('link', { name: 'На главную' })).toHaveAttribute(
      'href',
      '/',
    );

    const trigger = main.getByRole('button', { name: 'Найти команду' });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Поиск команд и лиг' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();

    await trigger.click();
    await dialog
      .getByRole('combobox', { name: 'Поиск команды или лиги' })
      .fill('Northbridge');
    await dialog.getByRole('option', { name: /^Northbridge/ }).click();
    await expect(page).toHaveURL('/teams/901');
  });
}

test('the skip link transfers keyboard focus to the main content', async ({
  page,
  browserName,
}) => {
  await page.goto('/');
  const skipLink = page.getByRole('link', { name: 'Перейти к содержимому' });
  if (browserName === 'webkit') {
    // Native tab-to-links preferences vary by OS (Windows skips links even with Alt).
    // Test activation here; Chromium and Firefox also verify the first Tab stop.
    await skipLink.focus();
  } else {
    await page.keyboard.press('Tab');
  }
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('the desktop header stays visible while scrolling', async ({ page }) => {
  for (const width of [1024, 1100, 1440]) {
    await page.setViewportSize({ width, height: 400 });
    await page.goto('/');
    const header = page.getByRole('banner');
    await expect(header).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Даты матчей' }),
    ).toBeVisible();

    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect.poll(async () => (await header.boundingBox())?.y).toBe(0);
    await expect(header).toBeInViewport();

    const skipLink = page.getByRole('link', { name: 'Перейти к содержимому' });
    await skipLink.focus();
    await page.keyboard.press('Enter');
    const main = page.getByRole('main');
    await expect(main).toBeFocused();
    const headerBottom = await header.evaluate(
      (element) => element.getBoundingClientRect().bottom,
    );
    await expect
      .poll(() => main.evaluate((element) => element.getBoundingClientRect().top))
      .toBeGreaterThanOrEqual(headerBottom);
  }
});

test('the compact desktop menu opens a section', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Меню', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Сравнение', exact: true }).click();
  await expect(page).toHaveURL('/compare');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Сравнение команд',
  );
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('opens and closes team and competition search from the header', async ({
  page,
}) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Поиск команд и лиг' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Поиск команд и лиг' });
  await expect(
    dialog.getByRole('combobox', { name: 'Поиск команды или лиги' }),
  ).toBeFocused();
  await dialog.getByRole('button', { name: 'Закрыть поиск' }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

for (const width of [360, 768, 1024, 1100, 1440]) {
  test(`the shell fits ${width}px and exposes the appropriate navigation`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/profile');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Профиль');
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('radio', { name: 'Системная' })).toBeChecked();

    const navigation = page.getByRole('navigation', { name: 'Разделы' });
    if (width < 1024) {
      await expect(navigation.getByRole('link')).toHaveCount(4);
      await expect(
        navigation.getByRole('button', { name: 'Войти' }),
      ).toHaveAttribute('aria-current', 'page');
      await expect(navigation).toBeInViewport();
    } else if (width < 1100) {
      await expect(
        page.getByRole('button', { name: 'Меню', exact: true }),
      ).toBeVisible();
      await expect(navigation).toHaveCount(0);
    } else {
      await expect(
        navigation.getByRole('link', { name: 'Сравнение' }),
      ).toBeVisible();
    }

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
}
