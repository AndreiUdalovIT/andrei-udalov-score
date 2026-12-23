import { expect, test } from '@playwright/test';

test('shows a stored club name in the page and browser title', async ({ page }) => {
  const name = 'Northbridge Athletic Football Club';
  await page.goto('/teams/901');

  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page).toHaveTitle(`${name} · Udalov Score`);
});

test('opens a team from its crest in the league standings', async ({ page }) => {
  await page.goto('/leagues/pl');

  const club = page.getByRole('table').getByRole('link', {
    name: 'Northbridge Athletic Football Club',
  });
  await club.locator('[data-slot="team-logo-fallback"]').click();
  await expect(page).toHaveURL('/teams/901');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Northbridge Athletic Football Club',
  );
});

test('opens a team from the match header', async ({ page }) => {
  await page.goto('/matches/900001');

  const home = page.getByRole('link', {
    name: 'Northbridge Athletic Football Club',
    exact: true,
  });
  const away = page.getByRole('link', {
    name: 'Westfield United Football Club',
    exact: true,
  });
  await expect(home).toHaveAttribute('href', '/teams/901');
  await away.getByText('Westfield United Football Club').click();
  await expect(page).toHaveURL('/teams/902');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Westfield United Football Club',
  );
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

test('shows only team fixtures and preserves the tournament when switching views', async ({
  page,
}) => {
  await page.goto('/teams/901?tab=matches');

  const tabs = page.getByRole('navigation', { name: 'Вкладки команды' });
  await expect(tabs.getByRole('link', { name: 'Матчи' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const matches = page.getByRole('region', { name: 'Матчи' });
  await expect(matches.locator('a[href="/matches/900002"]')).toBeVisible();
  await expect(matches.locator('a[href="/matches/900004"]')).toHaveCount(0);

  const views = matches.getByRole('navigation', { name: 'Расписание и результаты' });
  await views.getByRole('link', { name: 'Результаты' }).click();
  await expect(page).toHaveURL('/teams/901?tab=matches&view=results');
  await expect(matches.locator('a[href="/matches/900001"]')).toBeVisible();
  await expect(matches.locator('a[href="/matches/900003"]')).toHaveCount(0);

  const competitions = matches.getByRole('navigation', {
    name: 'Турнир матчей команды',
  });
  await competitions.getByRole('link', { name: 'Лига чемпионов' }).click();
  await expect(page).toHaveURL('/teams/901?tab=matches&comp=cl&view=results');
  await expect(matches.getByText('Пока нет результатов матчей')).toBeVisible();

  await views.getByRole('link', { name: 'Расписание' }).click();
  await expect(page).toHaveURL('/teams/901?tab=matches&comp=cl');
  await expect(
    competitions.getByRole('link', { name: 'Лига чемпионов' }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(matches.locator('a[href="/matches/900002"]')).toBeVisible();
});

test('opens a played match from a direct link to team results', async ({ page }) => {
  await page.goto('/teams/901?tab=matches&comp=pl&view=results');

  const result = page
    .getByRole('region', { name: 'Матчи' })
    .locator('a[href="/matches/900001"]')
    .filter({ visible: true });
  await expect(result.getByText('Счёт 2:1', { exact: true })).toBeVisible();
  await result.click();
  await expect(page).toHaveURL('/matches/900001');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    /Northbridge Athletic Football Club/,
  );
});

test('shows recent form for five or ten games and filters by venue', async ({
  page,
}) => {
  await page.goto('/teams/901');
  const form = page.getByRole('region', { name: 'Форма команды' });
  const fixtures = form.getByRole('listitem');

  await expect(fixtures).toHaveCount(5);
  await expect(fixtures.first().getByRole('link')).toHaveAttribute(
    'href',
    '/matches/900001',
  );

  await form.getByRole('radio', { name: '10 матчей' }).click();
  await expect(fixtures).toHaveCount(10);
  await expect(form.locator('a[href="/matches/900002"]')).toHaveCount(0);

  await form.getByRole('radio', { name: 'В гостях' }).click();
  await expect(fixtures).toHaveCount(5);
  await expect(fixtures.first().getByRole('link')).toHaveAttribute(
    'href',
    '/matches/900109',
  );
  await expect(fixtures.first()).toContainText('0 : 2');

  await form.getByRole('radio', { name: 'Дома' }).click();
  await expect(fixtures).toHaveCount(7);
  await expect(fixtures.first().getByRole('link')).toHaveAttribute(
    'href',
    '/matches/900001',
  );
  await expect(fixtures.last().getByRole('link')).toHaveAttribute(
    'href',
    '/matches/900003',
  );
});

test('shows the next three future matches and links to the full schedule', async ({
  page,
}) => {
  await page.goto('/teams/901');
  const upcoming = page.getByRole('region', { name: 'Ближайшие матчи' });
  const fixtures = upcoming.getByRole('listitem').getByRole('link');
  await expect(fixtures).toHaveCount(3);
  const links = await fixtures.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('href')),
  );
  expect(links).toEqual(['/matches/900005', '/matches/900002', '/matches/900006']);
  await expect(upcoming.getByText('Лига чемпионов')).toBeVisible();

  await upcoming.getByRole('link', { name: 'Все матчи' }).click();
  await expect(page).toHaveURL('/teams/901?tab=matches');
  await expect(page.locator('a[href="/matches/900007"]')).toBeVisible();
});

test('shows home and away strengths and switches the tournament in the URL', async ({
  page,
}) => {
  await page.goto('/teams/901?tab=stats');

  const tabs = page.getByRole('navigation', { name: 'Вкладки команды' });
  await expect(tabs.getByRole('link', { name: 'Статистика' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const tournaments = page.getByRole('navigation', {
    name: 'Турнир для статистики',
  });
  await expect(tournaments.getByRole('link', { name: 'АПЛ' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  const strengths = page.getByRole('region', { name: 'Сила атаки и обороны' });
  await expect(strengths.getByRole('heading', { name: 'Дома' })).toBeVisible();
  await expect(strengths.getByRole('heading', { name: 'В гостях' })).toBeVisible();
  await expect(strengths.getByText('Атака', { exact: true })).toHaveCount(2);
  await expect(strengths.getByText('Оборона', { exact: true })).toHaveCount(2);
  await expect(strengths.getByText('1,00', { exact: true }).first()).toBeVisible();
  await expect(
    strengths.getByText(/оборона ниже 1,00 — меньше пропущенных/),
  ).toBeVisible();

  await tournaments.getByRole('link', { name: 'Лига чемпионов' }).click();
  await expect(page).toHaveURL('/teams/901?tab=stats&comp=cl');
  await expect(
    tournaments.getByRole('link', { name: 'Лига чемпионов' }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(
    strengths.getByText('Недостаточно данных для оценки силы'),
  ).toBeVisible();

  await page.reload();
  await expect(
    tournaments.getByRole('link', { name: 'Лига чемпионов' }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(
    strengths.getByText('Недостаточно данных для оценки силы'),
  ).toBeVisible();
});

test('charts the selected club standings and leaves missing rounds visible', async ({
  page,
}) => {
  await page.goto('/teams/901?tab=stats&comp=pl');

  const history = page.getByRole('region', { name: 'Место и очки по турам' });
  const chart = history.getByRole('region', { name: 'Динамика по турам' });
  const values = chart.getByLabel('Значения за тур 3');
  await expect(values.getByText('Northbridge')).toBeVisible();
  await expect(values.getByText('4', { exact: true })).toBeVisible();
  await expect(chart.getByRole('radio', { name: 'Забито' })).toHaveCount(0);
  await expect(
    chart.getByText(/Расчётная история API.*очки до вычета штрафов/),
  ).toBeVisible();

  await chart.getByRole('radio', { name: 'Очки' }).click();
  await expect(values.getByText('7', { exact: true })).toBeVisible();

  await chart.getByRole('button', { name: 'Предыдущий тур на графике' }).click();
  await expect(
    chart.getByLabel('Значения за тур 2').getByText('Нет данных'),
  ).toBeVisible();
  await expect(
    chart.getByText(/Не удалось подтвердить расписание тура/),
  ).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Турнир для статистики' })
    .getByRole('link', { name: 'Лига чемпионов' })
    .click();
  await expect(page).toHaveURL('/teams/901?tab=stats&comp=cl');
  await expect(
    history.getByText('Для команды пока нет снимков таблицы по турам'),
  ).toBeVisible();
});

test('shows home and away results from the selected competition', async ({
  page,
}) => {
  await page.goto('/teams/901?tab=stats&comp=pl');

  const venue = page.getByRole('region', { name: 'Дома и в гостях' });
  const table = venue.getByRole('table', {
    name: 'Результаты команды дома и в гостях',
  });
  await expect(
    table.getByRole('columnheader', { name: 'Дома', exact: true }),
  ).toBeVisible();
  await expect(
    table.getByRole('columnheader', { name: 'В гостях', exact: true }),
  ).toBeVisible();
  const cells = (label: string) =>
    table
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name: label, exact: true }) })
      .getByRole('cell');
  await expect(cells('Матчи')).toHaveText(['6', '5']);
  await expect(cells('Забитые голы')).toHaveText(['12', '0']);
  await expect(cells('Очки')).toHaveText(['18', '0']);
  await expect(cells('Очки за матч')).toHaveText(['3,00', '0,00']);

  await page
    .getByRole('navigation', { name: 'Турнир для статистики' })
    .getByRole('link', { name: 'Лига чемпионов' })
    .click();
  await expect(page).toHaveURL('/teams/901?tab=stats&comp=cl');
  await expect(
    venue.getByText('Пока нет завершённых матчей для расчёта'),
  ).toBeVisible();
});

test('shows model accuracy for the selected tournament and links to the evaluated match', async ({
  page,
}) => {
  await page.goto('/teams/901?tab=stats&comp=pl');

  const accuracy = page.getByRole('region', { name: 'Точность модели' });
  await expect(accuracy.getByText('Угадано исходов')).toBeVisible();
  await expect(accuracy.getByText('из 1', { exact: true })).toBeVisible();
  await expect(accuracy.getByText(/100\s*%/)).toBeVisible();
  await expect(accuracy.getByText('0,380', { exact: true })).toBeVisible();
  await expect(accuracy.getByText('По турниру — 0,380')).toBeVisible();
  await expect(accuracy.getByRole('link', { name: /Исход угадан/ })).toHaveAttribute(
    'href',
    '/matches/900110',
  );

  await page
    .getByRole('navigation', { name: 'Турнир для статистики' })
    .getByRole('link', { name: 'Лига чемпионов' })
    .click();
  await expect(
    accuracy.getByText(
      'Пока нет завершённых матчей команды с опубликованным прогнозом',
    ),
  ).toBeVisible();
});

test('compares cumulative points with the selected pace at the same match count', async ({
  page,
}) => {
  await page.goto('/teams/901?tab=stats&comp=pl');

  const chart = page.getByRole('region', { name: 'Динамика по турам' });
  await expect(chart.getByRole('radio', { name: 'Место' })).toBeVisible();
  await expect(
    chart.getByRole('radiogroup', { name: 'Ориентир темпа' }),
  ).toHaveCount(0);

  await chart.getByRole('radio', { name: 'Очки' }).click();
  const references = chart.getByRole('radiogroup', { name: 'Ориентир темпа' });
  await expect(
    references.getByRole('radio', { name: 'Среднее по турниру' }),
  ).toBeChecked();
  const values = chart.getByLabel('Значения за тур 3');
  await expect(values.getByText('4,10', { exact: true })).toBeVisible();

  await references.getByRole('radio', { name: 'Темп 4-го места' }).click();
  await expect(values.getByText('7,00', { exact: true })).toBeVisible();
  await expect(values.getByText('7', { exact: true })).toBeVisible();

  await chart.getByRole('button', { name: 'Предыдущий тур на графике' }).click();
  const missing = chart.getByLabel('Значения за тур 2');
  await expect(missing.getByText('Нет данных')).toBeVisible();
  await expect(missing.getByText('—', { exact: true })).toBeVisible();
});
