import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { LeagueChartHistory } from './league-chart-history';

const mocks = vi.hoisted(() => ({
  seasons: vi.fn(),
  teams: vi.fn(),
  history: vi.fn(),
  push: vi.fn(),
}));

vi.mock('@/server/queries/competitions', () => ({
  getCompetitionSeasons: mocks.seasons,
}));
vi.mock('@/server/queries/teams', () => ({ getCompetitionTeams: mocks.teams }));
vi.mock('@/server/queries/standings-history', () => ({
  getCompetitionStandingsHistory: mocks.history,
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: mocks.push }),
}));

const clubs = ['Arsenal', 'Chelsea', 'Everton', 'Fulham', 'Liverpool'].map(
  (name, index) => ({
    id: index + 1,
    name,
    shortName: name,
  }),
);

const snapshots = [
  {
    matchday: 1,
    source: 'official',
    capturedAt: new Date('2026-08-16T18:00:00Z'),
    rows: [
      {
        playedGames: 3,
        won: 3,
        draw: 0,
        lost: 0,
        teamId: 1,
        position: 2,
        points: 3,
        goalsFor: 4,
        goalsAgainst: 1,
      },
    ],
  },
  {
    matchday: 2,
    source: 'reconstructed',
    capturedAt: new Date('2026-08-23T18:00:00Z'),
    rows: [
      {
        playedGames: 3,
        won: 3,
        draw: 0,
        lost: 0,
        teamId: 1,
        position: 4,
        points: 99,
        goalsFor: 5,
        goalsAgainst: 1,
      },
    ],
  },
  {
    matchday: 3,
    source: 'reconstructed',
    capturedAt: new Date('2026-08-30T18:00:00Z'),
    rows: [
      {
        playedGames: 3,
        won: 3,
        draw: 0,
        lost: 0,
        teamId: 1,
        position: 1,
        points: 9,
        goalsFor: 9,
        goalsAgainst: 2,
      },
    ],
  },
];

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'fixture');
  mocks.seasons.mockResolvedValue([2026, 2025, 2022]);
  mocks.teams.mockResolvedValue(clubs);
  mocks.history.mockResolvedValue({
    snapshots,
    coverage: {
      throughMatchday: 3,
      availableMatchdays: [1, 3],
      gaps: [
        { matchday: 2, knownMatches: 10, expectedMatches: 10, completedMatches: 9 },
      ],
    },
  });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it('preserves gaps and reports the capture time for an official snapshot', async () => {
  render(await LeagueChartHistory({ code: 'PL', query: { teams: '1' } }));

  expect(mocks.history).toHaveBeenCalledExactlyOnceWith('PL', 2026);
  expect(screen.getByText(/Снимки доступны для 2 из 3 туров/)).toBeInTheDocument();
  await userEvent.click(screen.getByText('Arsenal', { selector: 'summary' }));
  const table = within(
    screen.getByRole('table', { name: /Данные по турам.*Arsenal/ }),
  );
  const [, roundOne, roundTwo, roundThree] = table.getAllByRole('row');

  expect(roundOne).toHaveTextContent('3');
  expect(roundOne?.querySelector('time')).toHaveAttribute(
    'datetime',
    '2026-08-16T18:00:00.000Z',
  );
  expect(roundTwo).toHaveTextContent('Нет данных');
  expect(roundTwo).not.toHaveTextContent('99');
  expect(roundOne).toHaveTextContent('Официальный снимок');
  expect(roundThree).toHaveTextContent('9');
  expect(roundThree).toHaveTextContent('Расчётная история API');
  expect(screen.getByText(/очки до вычета штрафов/)).toBeVisible();

  const previous = screen.getByRole('button', { name: 'Предыдущий тур на графике' });
  await userEvent.click(previous);
  expect(screen.queryByText(/очки до вычета штрафов/)).toBeNull();
  expect(
    screen.getByText('Тур ещё не завершён. Завершено 9 из 10 матчей.'),
  ).toBeVisible();
  expect(
    screen
      .getByRole('region', { name: 'Динамика по турам' })
      .querySelector('rect[data-gap-round="2"]'),
  ).toBeInTheDocument();
  await userEvent.click(previous);
  expect(screen.queryByText(/Тур ещё не завершён/)).toBeNull();
  expect(
    within(screen.getByRole('region', { name: 'Динамика по турам' })).getByText(
      'Официальный снимок',
    ),
  ).toBeVisible();
});

it('keeps the season and club selection of an old link without filtering by source', async () => {
  render(
    await LeagueChartHistory({
      code: 'PL',
      query: { season: '2025', source: 'reconstructed', teams: '8,2,2,1,3,4,5' },
    }),
  );

  expect(mocks.history).toHaveBeenCalledExactlyOnceWith('PL', 2025);
  expect(screen.getAllByRole('button', { name: /^Убрать команду/ })).toHaveLength(4);
  expect(
    screen.queryByRole('button', { name: 'Убрать команду Liverpool' }),
  ).toBeNull();
  expect(screen.queryByRole('combobox', { name: 'Добавить команду' })).toBeNull();

  await userEvent.click(screen.getByRole('button', { name: 'Сбросить команды' }));
  expect(mocks.push).toHaveBeenCalledWith('/leagues/pl?tab=charts&season=2025', {
    scroll: false,
  });
});

it('keeps the season and club controls visible when history is empty', async () => {
  mocks.history.mockResolvedValue({
    snapshots: [],
    coverage: { throughMatchday: 0, availableMatchdays: [] },
  });
  render(
    await LeagueChartHistory({ code: 'PL', query: { source: 'reconstructed' } }),
  );

  expect(screen.getByRole('combobox', { name: 'Сезон' })).toBeInTheDocument();
  expect(
    screen.getByText('Для этого сезона пока нет снимков по турам'),
  ).toBeInTheDocument();
});

it('compares recorded match results and reports a tour without snapshots', async () => {
  render(await LeagueChartHistory({ code: 'PL', query: { teams: '1,2' } }));

  const user = userEvent.setup();
  await user.click(
    screen.getByText('Сравнение команд за тур 3', { selector: 'summary' }),
  );
  const table = within(
    screen.getByRole('table', { name: 'Сравнение команд за тур 3' }),
  );
  const wins = table.getByRole('row', { name: /Победы/ });
  expect(within(wins).getByRole('cell', { name: '3' })).toBeVisible();

  await user.click(
    screen.getByRole('button', { name: 'Предыдущий тур на графике' }),
  );
  expect(
    screen.queryByRole('table', { name: 'Сравнение команд за тур 2' }),
  ).toBeNull();
  expect(screen.getByText('За этот тур нет данных для обеих команд.')).toBeVisible();
});
