import { expect, test } from '@playwright/test';

import {
  browserTimeZoneCookie,
  calendarDayFormatter,
} from '../src/lib/football/calendar-day';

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

test('shows upcoming fixtures across tournaments in local calendar groups', async ({
  baseURL,
  context,
  page,
  timezoneId,
}) => {
  await context.addCookies([
    { name: browserTimeZoneCookie, value: timezoneId ?? 'UTC', url: baseURL },
  ]);
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/predictions?tab=upcoming');

  const upcoming = page.getByRole('region', { name: 'Ближайшие матчи' });
  await expect(
    upcoming.getByRole('heading', { name: 'Матчи на 7 дней' }),
  ).toBeVisible();
  const links = upcoming.locator('a[href^="/matches/"]');
  await expect(links).toHaveCount(5);
  expect(
    await links.evaluateAll((elements) =>
      elements.map((link) => link.getAttribute('href')),
    ),
  ).toEqual([
    '/matches/900004',
    '/matches/900005',
    '/matches/900002',
    '/matches/900006',
    '/matches/900007',
  ]);

  const cl = upcoming.locator('a[href="/matches/900004"]');
  await expect(cl).toContainText('ЛЧ');
  await expect(cl).toContainText(
    'Прогноз: победа хозяев 50%, ничья 30%, победа гостей 20%',
  );
  const kickoff = await cl.locator('time').first().getAttribute('datetime');
  expect(kickoff).not.toBeNull();
  const day = calendarDayFormatter(timezoneId).format(new Date(kickoff!));
  const group = cl.locator('xpath=ancestor::section[1]');
  await expect(group.locator('h3 time')).toHaveAttribute('datetime', day);
  await expect(upcoming.locator('a[href="/matches/900005"]')).toContainText('АПЛ');
  await expect(upcoming.locator('a[href="/matches/900005"]')).toContainText(
    'Без прогноза',
  );

  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test('filters tournaments, keeps the sort in the URL and allows resetting an empty filter', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/predictions?tab=upcoming');

  const upcoming = page.getByRole('region', { name: 'Ближайшие матчи' });
  const tournaments = upcoming.getByRole('navigation', { name: 'Турнир прогнозов' });
  const sort = upcoming.getByRole('radiogroup', { name: 'Сортировка прогнозов' });
  const links = upcoming.locator('a[href^="/matches/"]');
  await expect(tournaments.getByRole('link')).toHaveCount(7);
  await tournaments.getByRole('link', { name: 'Лига чемпионов' }).click();
  await expect(page).toHaveURL('/predictions?tab=upcoming&comp=cl');
  await expect(links).toHaveCount(2);
  await expect(upcoming.locator('a[href="/matches/900005"]')).toHaveCount(0);

  await sort.getByRole('radio', { name: 'Уверенные' }).click();
  await expect(page).toHaveURL('/predictions?tab=upcoming&comp=cl&sort=conf');
  await page.reload();
  await expect(sort.getByRole('radio', { name: 'Уверенные' })).toBeChecked();
  await expect(
    tournaments.getByRole('link', { name: 'Лига чемпионов' }),
  ).toHaveAttribute('aria-current', 'page');

  await tournaments.getByRole('link', { name: 'Ла Лига' }).click();
  await expect(page).toHaveURL('/predictions?tab=upcoming&comp=pd&sort=conf');
  await expect(
    upcoming.getByText('В выбранном турнире нет матчей в ближайшие 7 дней'),
  ).toBeVisible();
  await upcoming.getByRole('link', { name: 'Показать все турниры' }).click();
  await expect(page).toHaveURL('/predictions?tab=upcoming&sort=conf');
  await expect(links).toHaveCount(5);
  await expect(sort.getByRole('radio', { name: 'Уверенные' })).toBeChecked();

  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test('shows the same published season forecast as the league and switches tournaments', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/predictions?tab=season');
  const season = page.getByRole('region', { name: 'Прогноз сезона' });
  const tournaments = season.getByRole('navigation', {
    name: 'Турнир прогноза сезона',
  });
  await expect(tournaments.getByRole('link')).toHaveCount(6);
  await expect(tournaments.getByRole('link', { name: 'АПЛ' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const expectedPoints = season.getByRole('table', { name: 'Ожидаемые очки' });
  await expect(
    expectedPoints.getByRole('row', { name: /Northbridge/ }),
  ).toContainText('71,8');
  await expect(expectedPoints.getByRole('row', { name: /Westfield/ })).toContainText(
    '63,2',
  );
  await expect(season.getByText('Показан предыдущий прогноз')).toBeVisible();
  await expect(season.getByRole('button', { name: 'Пересчитать' })).toHaveCount(0);
  await expect(
    expectedPoints.getByRole('columnheader', { name: 'Пересчитано' }),
  ).toHaveCount(0);

  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);

  await tournaments.getByRole('link', { name: 'Лига чемпионов' }).click();
  await expect(page).toHaveURL('/predictions?tab=season&comp=cl');
  await expect(
    season.getByText('Опубликованного прогноза на этот сезон пока нет'),
  ).toBeVisible();
  await expect(expectedPoints).toHaveCount(0);
  await page.reload();
  await expect(
    tournaments.getByRole('link', { name: 'Лига чемпионов' }),
  ).toHaveAttribute('aria-current', 'page');
  await tournaments.getByRole('link', { name: 'АПЛ' }).click();
  await expect(page).toHaveURL('/predictions?tab=season');
  await expect(
    expectedPoints.getByRole('row', { name: /Northbridge/ }),
  ).toContainText('71,8');

  await page.goto('/leagues/pl?tab=forecast');
  const leagueForecast = page.getByRole('table', { name: 'Ожидаемые очки' });
  await expect(
    leagueForecast.getByRole('row', { name: /Northbridge/ }),
  ).toContainText('71,8');
  await expect(
    page.getByText('Показан предыдущий прогноз').filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Пересчитать' })).toHaveCount(0);
  await expect(
    leagueForecast.getByRole('columnheader', { name: 'Пересчитано' }),
  ).toHaveCount(0);
  await page.getByRole('link', { name: 'Как рассчитан прогноз сезона' }).click();
  await expect(page).toHaveURL('/predictions?tab=method#model-season');
  await expect(
    page.getByRole('heading', { name: 'Симуляция сезона' }),
  ).toBeInViewport();
});

test('reports model accuracy and baselines for the selected period and tournament', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/predictions?tab=accuracy');
  const accuracy = page.getByRole('region', { name: 'Точность модели' });
  const periods = accuracy.getByRole('radiogroup', { name: 'Период оценки' });
  const tournaments = accuracy.getByRole('navigation', {
    name: 'Турнир точности модели',
  });

  const summary = accuracy.getByLabel('Сводка точности');
  const table = accuracy.getByRole('table', { name: 'Точность по турнирам' });
  await expect(periods.getByRole('radio', { name: 'Сезон' })).toBeChecked();
  await expect(tournaments.getByRole('link')).toHaveCount(7);
  await expect(summary.getByText('Угадано исходов')).toBeVisible();
  await expect(summary.getByText('из 1', { exact: true })).toBeVisible();
  await expect(summary.getByText('0,380', { exact: true })).toBeVisible();
  await expect(summary.getByText('0,667', { exact: true })).toBeVisible();

  await expect(table.getByRole('row')).toHaveCount(8);
  const pl = table.getByRole('row', { name: /АПЛ/ });
  await expect(pl.getByRole('cell')).toHaveText(['1', '1', /100\s*%/, '0,380']);
  await expect(
    table.getByRole('row', { name: /Все турниры/ }).getByRole('cell'),
  ).toHaveText(['1', '1', /100\s*%/, '0,380']);
  const cl = table.getByRole('row', { name: /Лига чемпионов/ });
  await expect(cl.getByRole('cell').first()).toHaveText('0');
  await expect(cl.getByText('Нет данных', { exact: true })).toHaveCount(3);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);

  await tournaments.getByRole('link', { name: 'Лига чемпионов' }).click();
  await expect(page).toHaveURL('/predictions?tab=accuracy&comp=cl');
  await expect(table.getByRole('link', { name: 'Лига чемпионов' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(pl.getByRole('cell')).toHaveText(['1', '1', /100\s*%/, '0,380']);
  await expect(
    accuracy.getByText(
      'За этот период ещё нет завершённых матчей с опубликованным прогнозом',
    ),
  ).toBeVisible();
  await periods.getByRole('radio', { name: '7 дней' }).click();
  await expect(page).toHaveURL('/predictions?tab=accuracy&comp=cl&period=d7');
  await page.reload();
  await expect(periods.getByRole('radio', { name: '7 дней' })).toBeChecked();
  await expect(
    tournaments.getByRole('link', { name: 'Лига чемпионов' }),
  ).toHaveAttribute('aria-current', 'page');

  await table.getByRole('link', { name: 'АПЛ' }).click();
  await expect(page).toHaveURL('/predictions?tab=accuracy&comp=pl&period=d7');
  await periods.getByRole('radio', { name: 'Сезон' }).click();
  await expect(page).toHaveURL('/predictions?tab=accuracy&comp=pl');
  await expect(summary.getByText('0,380', { exact: true })).toBeVisible();
  await table.getByRole('link', { name: 'Все турниры' }).click();
  await expect(page).toHaveURL('/predictions?tab=accuracy');
});

test('shows calibration and outcome distributions from the scored forecasts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/predictions?tab=accuracy&comp=pl');
  const calibration = page.getByRole('region', { name: 'Калибровка' });
  const plot = calibration.getByRole('group', { name: 'График калибровки' });
  await expect(plot.getByRole('button')).toHaveCount(3);
  const homeBin = plot.getByRole('button', { name: /Диапазон 50–60 %/ });
  await homeBin.click();
  await expect(homeBin).toHaveAttribute('aria-pressed', 'true');
  await expect(
    calibration.getByText('Диапазон 50–60 %', { exact: true }),
  ).toBeVisible();

  const scopes = calibration.getByRole('radiogroup', { name: 'Исходы калибровки' });
  await scopes.getByRole('radio', { name: 'Х', exact: true }).click();
  await expect(plot.getByRole('button')).toHaveCount(1);
  await expect(plot.getByRole('button')).toHaveAccessibleName(
    /модель 30\s*%, факт 0\s*%/,
  );
  await scopes.getByRole('radio', { name: 'Все', exact: true }).click();
  await expect(plot.getByRole('button')).toHaveCount(3);

  const outcomes = page.getByRole('region', { name: 'Распределение исходов' });
  await expect(
    outcomes.getByRole('img', {
      name: /Выбор наиболее вероятного исхода: П1 100\s*%, Х 0\s*%, П2 0\s*%/,
    }),
  ).toBeVisible();
  await expect(
    outcomes.getByRole('img', {
      name: /Средние вероятности модели: П1 50\s*%, Х 30\s*%, П2 20\s*%/,
    }),
  ).toBeVisible();
  await expect(
    outcomes.getByRole('img', {
      name: /Фактические исходы: П1 100\s*%, Х 0\s*%, П2 0\s*%/,
    }),
  ).toBeVisible();

  const topThree = page.getByRole('region', { name: 'Точный счёт' });
  await expect(topThree.getByText('0 из 1', { exact: true })).toBeVisible();
  const rounds = page.getByRole('region', { name: 'Точность по турам' });
  await expect(rounds.getByText('Тур 3', { exact: true })).toBeVisible();
  const roundDetails = rounds.getByLabel('Значения за тур 3');
  await expect(roundDetails.getByText('1 из 1', { exact: true })).toBeVisible();
  await expect(roundDetails.getByText(/100\s*%/)).toHaveCount(2);
  await expect(roundDetails.getByText(/33,3\s*%/)).toBeVisible();
  await expect(
    rounds.getByRole('button', { name: 'Предыдущий тур точности' }),
  ).toBeDisabled();
  await expect(
    rounds.getByRole('button', { name: 'Следующий тур точности' }),
  ).toBeDisabled();
  const unexpected = page.getByRole('region', {
    name: 'Самые неожиданные результаты',
  });
  await expect(
    unexpected.getByText('За этот период неожиданных результатов нет'),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test('opens weekly accuracy from home and navigates to its methodology', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/');
  const favorites = page.getByRole('region', { name: 'Мои команды' });
  await expect(
    favorites.getByRole('button', { name: 'Выбрать команды' }),
  ).toBeEnabled();

  const homeAccuracy = page.getByRole('region', { name: 'Точность модели' });
  const accuracyLink = homeAccuracy.getByRole('link', { name: 'Точность модели' });
  await accuracyLink.scrollIntoViewIfNeeded();
  await expect(accuracyLink).toBeInViewport();
  await accuracyLink.click();
  await expect(page).toHaveURL('/predictions?tab=accuracy&period=d7');
  const accuracy = page.getByRole('region', { name: 'Точность модели' });
  await expect(accuracy.getByRole('radio', { name: '7 дней' })).toBeChecked();
  await accuracy.getByRole('link', { name: 'Как оцениваем точность' }).click();
  await expect(page).toHaveURL('/predictions?tab=method#model-accuracy');
  await expect(
    page.getByRole('heading', { name: 'Как оцениваем точность' }),
  ).toBeInViewport();
  await page
    .getByRole('contentinfo', { name: 'О проекте' })
    .getByRole('link', { name: 'Методология' })
    .click();
  await expect(page).toHaveURL('/predictions?tab=method');
});

test('explains the model with a computed example, version history and section links', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/predictions?tab=method');
  const methodology = page.getByRole('region', { name: 'Методология' });
  const contents = methodology.getByRole('navigation', {
    name: 'Содержание методологии',
  });
  await expect(contents.getByRole('link')).toHaveCount(7);
  const example = methodology.getByRole('region', { name: 'Пример расчёта матча' });
  await expect(
    example.getByRole('table', { name: 'Вероятности точного счёта' }),
  ).toBeVisible();
  await expect(example.getByText('1 : 0 · 12,1 %')).toBeVisible();
  await expect(
    example.getByText(/Прогноз: победа хозяев 59%, ничья 23%, победа гостей 18%/),
  ).toBeAttached();
  await expect(
    methodology.getByText('poisson-domestic-club-v2', { exact: true }),
  ).toBeAttached();
  await expect(
    methodology.getByText('poisson-cl-club-v2', { exact: true }),
  ).toBeAttached();
  await expect(
    methodology.getByRole('link', { name: 'Открыть прогноз сезона' }),
  ).toHaveAttribute('href', '/predictions?tab=season');
  await contents.getByRole('link', { name: 'Как оцениваем точность' }).click();
  await expect(page).toHaveURL('/predictions?tab=method#model-accuracy');
  await expect(
    methodology.getByRole('heading', { name: 'Как оцениваем точность' }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await methodology.getByRole('link', { name: 'Открыть точность модели' }).click();
  await expect(page).toHaveURL('/predictions?tab=accuracy');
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

test('shares the favorite match filter between league matches and upcoming predictions', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'football-favorite-teams',
      JSON.stringify({ state: { teamIds: [903] }, version: 1 }),
    );
  });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/leagues/pl?tab=matches&round=4');
  const league = page.locator('section[aria-labelledby="league-section-heading"]');
  await expect(league.locator('a[href="/matches/900001"]')).toBeVisible();
  await league.getByRole('switch', { name: 'Только мои команды' }).click();
  await expect(league.getByText('Матчей избранных команд нет')).toBeVisible();

  await page
    .getByRole('link', { name: 'Прогнозы', exact: true })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL('/predictions');
  const upcoming = page.getByRole('region', { name: 'Ближайшие матчи' });
  const filter = upcoming.getByRole('switch', { name: 'Только мои команды' });
  const links = upcoming.locator('a[href^="/matches/"]');
  await expect(filter).toBeChecked();
  await expect(links).toHaveCount(1);
  await expect(links).toHaveAttribute('href', '/matches/900004');
  await expect(upcoming.getByText('1 матч · с прогнозом: 1')).toBeVisible();
  await expect(upcoming.getByRole('heading', { name: /1 матч/ })).toHaveCount(1);
  await expect(links.locator('[data-favorite-team]')).toHaveCount(1);

  await upcoming
    .getByRole('navigation', { name: 'Турнир прогнозов' })
    .getByRole('link', { name: 'АПЛ' })
    .click();
  await expect(page).toHaveURL('/predictions?tab=upcoming&comp=pl');
  await expect(filter).toBeChecked();
  await expect(upcoming.getByText('Матчей избранных команд нет')).toBeVisible();
  await upcoming.getByRole('button', { name: 'Показать все матчи' }).click();
  await expect(filter).not.toBeChecked();
  await expect(links).toHaveCount(3);
  await expect(upcoming.getByText('3 матча · с прогнозом: 0')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
