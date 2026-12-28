import { expect, test } from '@playwright/test';

test('opens the selected day from home and navigates the calendar week', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/?date=2026-09-10');
  await page.getByRole('link', { name: 'Весь календарь' }).click();
  await expect(page).toHaveURL('/calendar?date=2026-09-10');

  const week = page.getByRole('navigation', { name: 'Неделя матчей' });
  const selected = week.locator('[aria-current="date"]');
  await expect(week.locator('time')).toHaveCount(7);
  await expect(week.locator('time').first()).toHaveAttribute(
    'datetime',
    '2026-09-07',
  );
  await expect(selected).toHaveAccessibleName(/10 сентября 2026 г., 1 матч/);
  const match = page.locator(
    'section[aria-labelledby="calendar-day-heading"] a[href="/matches/900001"]',
  );
  await expect(match).toBeVisible();
  const summary = page.getByRole('region', { name: 'Итоги прогнозов за день' });
  await expect(summary.getByText('Завершено 1 из 1')).toBeVisible();
  await expect(summary.getByText('Нет оценённых прогнозов')).toBeVisible();

  await week.getByRole('link', { name: 'Следующая неделя' }).click();
  await expect(page).toHaveURL('/calendar?date=2026-09-17');
  await expect(
    page.getByText('В этот день матчей нет').filter({ visible: true }),
  ).toBeVisible();
  await expect(week.locator('time').first()).toHaveAttribute(
    'datetime',
    '2026-09-14',
  );
  await page.goBack();
  await expect(match).toBeVisible();
  await page.reload();
  await expect(selected).toHaveAttribute('href', '/calendar?date=2026-09-10');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test('warns about the applicable sync and remembers dismissal for the selected tournament', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-09-11T18:00:00Z'));
  await page.goto('/calendar?date=2026-09-11&comp=sa');

  const warning = page
    .getByRole('status')
    .filter({ hasText: 'Расписание может быть устаревшим.' });
  const tournaments = page.getByRole('navigation', { name: 'Турнир календаря' });
  await expect(warning.locator('time')).toHaveAttribute(
    'datetime',
    '2026-09-11T01:00:00.000Z',
  );
  await warning
    .getByRole('button', { name: 'Скрыть уведомление об обновлении' })
    .click();
  await expect(warning).toBeHidden();

  await page.reload();
  await expect(
    page.getByRole('heading', { name: /пятница, 11 сентября/i }),
  ).toBeVisible();
  await expect(warning).toBeHidden();

  await tournaments.getByRole('link', { name: 'Бундеслига' }).click();
  await expect(page).toHaveURL('/calendar?date=2026-09-11&comp=bl1');
  await expect(warning.locator('time')).toHaveAttribute(
    'datetime',
    '2026-09-11T10:00:00.000Z',
  );

  await tournaments.getByRole('link', { name: 'Серия А' }).click();
  await expect(page).toHaveURL('/calendar?date=2026-09-11&comp=sa');
  await expect(warning).toBeHidden();
});

test('filters tournaments and chooses a date in another month', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/calendar?date=2026-09-10');
  const tournaments = page.getByRole('navigation', { name: 'Турнир календаря' });
  const week = page.getByRole('navigation', { name: 'Неделя матчей' });
  const selected = week.locator('[aria-current="date"]');
  await expect(tournaments.getByRole('link')).toHaveCount(7);
  await expect(
    tournaments.getByRole('link', { name: 'Все турниры' }),
  ).toHaveAttribute('aria-current', 'page');

  await tournaments.getByRole('link', { name: 'Лига чемпионов' }).click();
  await expect(page).toHaveURL('/calendar?date=2026-09-10&comp=cl');
  await expect(selected).toHaveAccessibleName(/0 матчей/);
  await expect(
    page.getByText('В этот день матчей нет').filter({ visible: true }),
  ).toBeVisible();

  await tournaments.getByRole('link', { name: 'АПЛ' }).click();
  await expect(page).toHaveURL('/calendar?date=2026-09-10&comp=pl');
  await expect(selected).toHaveAccessibleName(/1 матч/);
  await week.getByRole('button', { name: 'Выбрать дату' }).click();
  const picker = page.getByRole('dialog', { name: 'Выбор даты' });
  await expect(picker).toBeVisible();
  await expect(picker.getByText('сентябрь 2026 г.', { exact: true })).toBeVisible();
  await picker.getByRole('button', { name: 'Предыдущий месяц' }).click();
  await expect(picker.getByText('август 2026 г.', { exact: true })).toBeVisible();
  await picker.getByRole('link', { name: /30 августа 2026 г./ }).click();
  await expect(page).toHaveURL('/calendar?date=2026-08-30&comp=pl');
  await expect(picker).toBeHidden();
  await expect(
    page.locator(
      'section[aria-labelledby="calendar-day-heading"] a[href="/matches/900110"]',
    ),
  ).toBeVisible();
  await expect(selected).toHaveAccessibleName(/30 августа 2026 г., 1 матч/);
  const summary = page.getByRole('region', { name: 'Итоги прогнозов за день' });
  await expect(summary.getByText('1 из 1', { exact: true })).toBeVisible();
  await expect(summary.getByText(/100\s*%/)).toBeVisible();
  await page.reload();
  await expect(tournaments.getByRole('link', { name: 'АПЛ' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test('offers the next recorded match across weeks and resets an empty tournament filter', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/calendar?date=2026-09-06&comp=pl');
  const next = page.getByRole('link', { name: 'К следующей дате с матчами' });
  await expect(
    page.getByText('В этот день матчей нет').filter({ visible: true }),
  ).toBeVisible();
  await expect(next).toHaveAttribute('href', '/calendar?date=2026-09-10&comp=pl');
  await next.click();
  await expect(page).toHaveURL('/calendar?date=2026-09-10&comp=pl');

  await page
    .getByRole('navigation', { name: 'Турнир календаря' })
    .getByRole('link', { name: 'Лига чемпионов' })
    .click();
  await expect(page).toHaveURL('/calendar?date=2026-09-10&comp=cl');
  await page.getByRole('link', { name: 'Показать все турниры' }).click();
  await expect(page).toHaveURL('/calendar?date=2026-09-10');
  await expect(
    page.locator(
      'section[aria-labelledby="calendar-day-heading"] a[href="/matches/900001"]',
    ),
  ).toBeVisible();

  await page.goto('/calendar?date=2030-01-01');
  await expect(
    page
      .getByText('В загруженном расписании нет матчей после этой даты.')
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(next).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test('keeps the compact date controls below the mobile header while scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 320 });
  await page.goto('/calendar?date=2026-09-10&comp=pl');
  const week = page.getByRole('navigation', { name: 'Неделя матчей' });
  const compact = page.getByRole('navigation', { name: 'Быстрый выбор даты' });
  await expect(week).toBeVisible();
  await expect(compact).toBeHidden();

  await week.evaluate((element) => {
    window.scrollTo(0, window.scrollY + element.getBoundingClientRect().bottom - 48);
  });
  await expect(compact).toBeVisible();
  await expect(compact.locator('time')).toHaveAttribute('datetime', '2026-09-10');
  await expect(compact.getByText('АПЛ')).toBeVisible();
  await expect
    .poll(async () => {
      const top = (await compact.boundingBox())?.y ?? -100;
      const bottom = await page
        .getByRole('banner')
        .evaluate((element) => element.getBoundingClientRect().bottom);
      return Math.abs(top - bottom);
    })
    .toBeLessThanOrEqual(1);
  await expect(
    compact.getByRole('link', { name: 'Предыдущий день' }),
  ).toHaveAttribute('href', '/calendar?date=2026-09-09&comp=pl');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);

  await compact.getByRole('link', { name: 'Следующий день' }).click();
  await expect(page).toHaveURL('/calendar?date=2026-09-11&comp=pl');
  await expect(week.locator('[aria-current="date"] time')).toHaveAttribute(
    'datetime',
    '2026-09-11',
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(compact).toBeHidden();

  await page.setViewportSize({ width: 1440, height: 320 });
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(compact).toBeHidden();
});

test.describe('Asia/Tokyo', () => {
  test.use({ timezoneId: 'Asia/Tokyo' });

  test('shows a finished match on the local calendar day after UTC midnight', async ({
    page,
  }) => {
    await page.goto('/calendar?date=2026-09-11&comp=pl');
    const week = page.getByRole('navigation', { name: 'Неделя матчей' });
    const match = page.locator(
      'section[aria-labelledby="calendar-day-heading"] a[href="/matches/900001"]',
    );
    await expect(match).toBeVisible();
    await expect(week.locator('[aria-current="date"]')).toHaveAccessibleName(
      /11 сентября 2026 г., 1 матч/,
    );
    await week.locator('a[href="/calendar?date=2026-09-10&comp=pl"]').click();
    await expect(page).toHaveURL('/calendar?date=2026-09-10&comp=pl');
    await expect(
      page.getByText('В этот день матчей нет').filter({ visible: true }),
    ).toBeVisible();
    await expect(match).toHaveCount(0);
  });
});

test('keeps the favorite match filter across dates and from home to calendar', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'football-favorite-teams',
      JSON.stringify({ state: { teamIds: [903] }, version: 1 }),
    );
  });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/?date=2026-09-10');
  const home = page.locator('section[aria-labelledby="home-matches"]');
  const homeFilter = home.getByRole('switch', { name: 'Только мои команды' });
  await expect(home.locator('a[href="/matches/900001"]')).toBeVisible();
  await homeFilter.click();
  await expect(home.getByText('Матчей избранных команд нет')).toBeVisible();

  await page.getByRole('link', { name: 'Весь календарь' }).click();
  await expect(page).toHaveURL('/calendar?date=2026-09-10');
  const day = page.locator('section[aria-labelledby="calendar-day-heading"]');
  const filter = day.getByRole('switch', { name: 'Только мои команды' });
  const week = page.getByRole('navigation', { name: 'Неделя матчей' });
  const selected = week.locator('[aria-current="date"]');
  await expect(filter).toBeChecked();
  await expect(selected).toHaveAccessibleName(/0 матчей/);
  await expect(day.getByText('Матчей избранных команд нет')).toBeVisible();
  await week.getByRole('link', { name: 'Следующая неделя' }).click();
  await expect(page).toHaveURL('/calendar?date=2026-09-17');
  await expect(filter).toBeChecked();
  await week.getByRole('link', { name: 'Предыдущая неделя' }).click();
  await expect(page).toHaveURL('/calendar?date=2026-09-10');
  await expect(filter).toBeChecked();
  await day.getByRole('button', { name: 'Показать все матчи' }).click();
  await expect(filter).not.toBeChecked();
  await expect(selected).toHaveAccessibleName(/1 матч/);
  await expect(day.locator('a[href="/matches/900001"]')).toBeVisible();
  await expect(day.getByText('Завершено 1 из 1')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
