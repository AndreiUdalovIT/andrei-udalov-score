import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useFavoriteMatchFilter } from '@/lib/football/favorite-matches';
import { useFavoriteTeams } from '@/lib/football/favorite-teams';

import { LeagueMatches } from './league-matches';

const mocks = vi.hoisted(() => ({
  seasons: vi.fn(),
  competition: vi.fn(),
  matches: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('@/server/queries/competitions', () => ({
  getCompetitionSeasons: mocks.seasons,
  getCompetition: mocks.competition,
}));
vi.mock('@/server/queries/matches', () => ({
  getCompetitionMatchFeed: mocks.matches,
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => ({ value: 'Europe/Moscow' }) }),
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));

function match(
  id: number,
  matchday: number | null,
  kickoff: string,
  stage = 'REGULAR_SEASON',
) {
  return {
    id,
    matchday,
    stage,
    utcDate: new Date(kickoff),
    status: 'FINISHED',
    homeTeamId: 1,
    awayTeamId: 2,
    homeTeam: { id: 1, name: 'Хозяева', shortName: 'Хозяева' },
    awayTeam: { id: 2, name: 'Гости', shortName: 'Гости' },
    homeGoals: 2,
    awayGoals: 1,
  };
}

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'fixture');
  mocks.seasons.mockResolvedValue([2026, 2025]);
  mocks.competition.mockResolvedValue({ currentMatchday: 3 });
  mocks.matches.mockResolvedValue([
    match(10, 1, '2026-08-15T13:00:00Z'),
    match(30, 3, '2026-08-29T13:00:00Z'),
    match(11, 1, '2026-09-11T22:30:00Z'),
  ]);
});

afterEach(() => {
  act(() => {
    useFavoriteMatchFilter.setState(useFavoriteMatchFilter.getInitialState());
    useFavoriteTeams.setState(useFavoriteTeams.getInitialState());
  });
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it('keeps rescheduled matches in their original round and groups them by local date', async () => {
  const { container } = render(
    await LeagueMatches({ code: 'PL', view: 'rounds', round: '1' }),
  );

  expect(mocks.matches).toHaveBeenCalledExactlyOnceWith('PL', 2026);
  expect(
    screen.getAllByRole('link').map((link) => link.getAttribute('href')),
  ).toEqual(['/matches/10', '/matches/11']);
  expect(
    Array.from(container.querySelectorAll('h3 time'), (time) =>
      time.getAttribute('datetime'),
    ),
  ).toEqual(['2026-08-15', '2026-09-12']);
  expect(screen.getByRole('heading', { name: /12 сентября/ })).toBeInTheDocument();

  expect(screen.getByRole('combobox', { name: 'Тур' })).toHaveTextContent('Тур 1');
  expect(screen.getByRole('button', { name: 'Предыдущий тур' })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: 'Следующий тур' }));
  expect(mocks.push).toHaveBeenCalledWith('/leagues/pl?tab=matches&round=3', {
    scroll: false,
  });
});

it.each(['rounds', 'dates'] as const)(
  'shows the saved prediction in %s view',
  async (view) => {
    mocks.matches.mockResolvedValue([
      {
        ...match(10, 1, '2026-08-15T13:00:00Z'),
        prediction: {
          percentages: { home: 52, draw: 27, away: 21 },
          favorite: 'home',
          outcome: 'home',
        },
      },
      match(11, 1, '2026-08-15T16:00:00Z'),
    ]);

    render(
      await LeagueMatches({ code: 'PL', view, round: '1', week: '2026-08-10' }),
    );

    expect(screen.getByText('Прогноз модели, %')).toBeVisible();
    expect(
      screen.getByRole('link', {
        name: /Прогноз: победа хозяев 52%.*Модель угадала исход/,
      }),
    ).toHaveAttribute('href', '/matches/10');
    expect(screen.getByText('Без прогноза')).toBeInTheDocument();
  },
);

it.each([{ round: undefined }, { round: '2' }, { round: ['1', '3'] }])(
  'uses the current round when the requested round is unavailable ($round)',
  async ({ round }) => {
    render(await LeagueMatches({ code: 'PL', view: 'rounds', round }));

    expect(screen.getByRole('combobox', { name: 'Тур' })).toHaveTextContent('Тур 3');
    expect(screen.getByRole('link')).toHaveAttribute('href', '/matches/30');
    expect(screen.getByRole('button', { name: 'Следующий тур' })).toBeDisabled();
  },
);

it('only includes Champions League matches from the season’s main stage', async () => {
  mocks.matches.mockResolvedValue([
    match(31, 3, '2026-10-20T19:00:00Z', 'LEAGUE_STAGE'),
    match(32, 3, '2027-03-03T20:00:00Z', 'LAST_16'),
  ]);

  render(await LeagueMatches({ code: 'CL', view: 'rounds', round: '3' }));

  expect(screen.getByRole('link')).toHaveAttribute('href', '/matches/31');
});

it('uses the local Monday and includes matches from different rounds in the same week', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-06T21:15:00Z'));
  mocks.matches.mockResolvedValue([
    match(29, 3, '2026-09-06T20:59:00Z'),
    match(40, 4, '2026-09-06T21:00:00Z'),
    match(11, 1, '2026-09-11T22:30:00Z'),
  ]);

  const { container } = render(await LeagueMatches({ code: 'PL', view: 'dates' }));

  expect(screen.getByRole('radio', { name: 'По датам' })).toBeChecked();
  expect(screen.getByRole('combobox', { name: 'Неделя' })).toHaveTextContent(
    /7.*13.*сент/,
  );
  expect(
    screen.getAllByRole('link').map((link) => link.getAttribute('href')),
  ).toEqual(['/matches/40', '/matches/11']);
  expect(
    Array.from(container.querySelectorAll('h3 time'), (time) =>
      time.getAttribute('datetime'),
    ),
  ).toEqual(['2026-09-07', '2026-09-12']);

  await userEvent.click(screen.getByRole('button', { name: 'Предыдущая неделя' }));
  expect(mocks.push).toHaveBeenLastCalledWith(
    '/leagues/pl?tab=matches&view=dates&week=2026-08-31',
    { scroll: false },
  );
  await userEvent.click(screen.getByRole('radio', { name: 'По турам' }));
  expect(mocks.push).toHaveBeenLastCalledWith('/leagues/pl?tab=matches', {
    scroll: false,
  });
});

it('opens an empty week from a date within it and keeps week navigation available', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-11T15:00:00Z'));

  render(await LeagueMatches({ code: 'PL', view: 'dates', week: '2026-08-20' }));

  expect(screen.getByText('На этой неделе нет матчей')).toBeInTheDocument();
  expect(screen.queryByRole('link')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Следующая неделя' }));
  expect(mocks.push).toHaveBeenLastCalledWith(
    '/leagues/pl?tab=matches&view=dates&week=2026-08-24',
    { scroll: false },
  );
});

it('includes a knockout match without a round number in the selected week', async () => {
  mocks.matches.mockResolvedValue([
    match(32, null, '2027-03-03T20:00:00Z', 'LAST_16'),
  ]);

  render(await LeagueMatches({ code: 'CL', view: 'dates', week: '2027-03-01' }));

  expect(screen.getByRole('link')).toHaveAttribute('href', '/matches/32');
});

const club = { id: 3, name: 'Третий клуб', shortName: 'Третий клуб' };

it('filters home and away matches in the selected round and keeps the filter on navigation', async () => {
  mocks.matches.mockResolvedValue([
    { ...match(10, 1, '2026-08-15T13:00:00Z'), homeTeam: club, homeTeamId: club.id },
    match(12, 1, '2026-08-16T13:00:00Z'),
    match(30, 3, '2026-08-29T13:00:00Z'),
    { ...match(11, 1, '2026-09-11T22:30:00Z'), awayTeam: club, awayTeamId: club.id },
  ]);

  render(await LeagueMatches({ code: 'PL', view: 'rounds', round: '1', team: '3' }));

  expect(screen.getByRole('combobox', { name: 'Команда' })).toHaveTextContent(
    club.shortName,
  );
  expect(
    screen.getAllByRole('link').map((link) => link.getAttribute('href')),
  ).toEqual(['/matches/10', '/matches/11']);
  expect(screen.queryByRole('heading', { name: /16 августа/ })).toBeNull();

  await userEvent.click(screen.getByRole('button', { name: 'Следующий тур' }));
  expect(mocks.push).toHaveBeenLastCalledWith(
    '/leagues/pl?tab=matches&round=3&team=3',
    { scroll: false },
  );
  await userEvent.click(screen.getByRole('radio', { name: 'По датам' }));
  expect(mocks.push).toHaveBeenLastCalledWith(
    '/leagues/pl?tab=matches&view=dates&team=3',
    { scroll: false },
  );
});

it('keeps the selected week and its navigation when the team has no matches that week', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-11T15:00:00Z'));
  mocks.matches.mockResolvedValue([
    { ...match(10, 1, '2026-08-15T13:00:00Z'), homeTeam: club, homeTeamId: club.id },
    match(20, 2, '2026-08-22T13:00:00Z'),
    match(30, 3, '2026-08-29T13:00:00Z'),
  ]);

  render(
    await LeagueMatches({
      code: 'PL',
      view: 'dates',
      week: '2026-08-17',
      team: '3',
    }),
  );

  expect(
    screen.getByText('У выбранной команды нет матчей за этот период'),
  ).toBeInTheDocument();
  expect(screen.queryByRole('link')).toBeNull();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Следующая неделя' }));
  expect(mocks.push).toHaveBeenLastCalledWith(
    '/leagues/pl?tab=matches&view=dates&week=2026-08-24&team=3',
    { scroll: false },
  );

  // Radix uses scrolling when it focuses a list option, which JSDOM omits.
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  });
  try {
    screen.getByRole('combobox', { name: 'Команда' }).focus();
    await user.keyboard('{Enter}{Home}{Enter}');
  } finally {
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  }
  expect(mocks.push).toHaveBeenLastCalledWith(
    '/leagues/pl?tab=matches&view=dates&week=2026-08-17',
    { scroll: false },
  );
});

it.each([{ team: '999999' }, { team: ['1', '2'] }])(
  'shows all matches when the team filter is invalid ($team)',
  async ({ team }) => {
    render(await LeagueMatches({ code: 'PL', view: 'rounds', round: '1', team }));

    expect(screen.getByRole('combobox', { name: 'Команда' })).toHaveTextContent(
      'Все команды',
    );
    expect(screen.getAllByRole('link')).toHaveLength(2);
  },
);

it.each(['rounds', 'dates'] as const)(
  'combines the favorite filter with the selected period and team in %s view',
  async (view) => {
    useFavoriteTeams.setState({ hydrated: true, teamIds: [3] });
    mocks.matches.mockResolvedValue([
      { ...match(10, 1, '2026-08-15T13:00:00Z'), homeTeam: club, homeTeamId: 3 },
      match(12, 1, '2026-08-15T15:00:00Z'),
      { ...match(11, 1, '2026-08-16T13:00:00Z'), awayTeam: club, awayTeamId: 3 },
    ]);
    const selection = { code: 'PL', view, round: '1', week: '2026-08-10' } as const;
    const { rerender } = render(await LeagueMatches(selection));
    const filter = screen.getByRole('switch', { name: 'Только мои команды' });
    await userEvent.click(filter);
    expect(
      screen.getAllByRole('link').map((link) => link.getAttribute('href')),
    ).toEqual(['/matches/10', '/matches/11']);

    rerender(await LeagueMatches({ ...selection, team: '2' }));
    expect(screen.getByRole('link')).toHaveAttribute('href', '/matches/10');

    act(() => useFavoriteTeams.getState().setTeamIds([999]));
    expect(screen.getByText('Матчей избранных команд нет')).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Команда' })).toHaveTextContent(
      'Гости',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Показать все матчи' }),
    );
    expect(
      screen.getAllByRole('link').map((link) => link.getAttribute('href')),
    ).toEqual(['/matches/10', '/matches/12']);
  },
);
