import { render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { calculateVenueStats } from '@/lib/football/venue-stats';

import { CurrentStandings } from './current-standings';

const queries = vi.hoisted(() => ({
  seasons: vi.fn(),
  official: vi.fn(),
  capturedAt: vi.fn().mockResolvedValue(null),
  venue: vi.fn(),
}));

vi.mock('@/server/queries/competitions', () => ({
  getCompetitionSeasons: queries.seasons,
}));
vi.mock('@/server/queries/standings', () => ({
  getCompetitionStandings: queries.official,
  getOfficialStandingsCapturedAt: queries.capturedAt,
}));
vi.mock('@/server/queries/venue-stats', () => ({
  getCompetitionVenueStats: queries.venue,
}));

const rows = [
  {
    teamId: 1,
    team: { name: 'Первый клуб', shortName: 'Первый', crest: null },
    playedGames: 2,
    won: 0,
    draw: 1,
    lost: 1,
    goalsFor: 1,
    goalsAgainst: 2,
    goalDifference: -1,
    points: 1,
  },
  {
    teamId: 2,
    team: { name: 'Второй клуб', shortName: 'Второй', crest: null },
    playedGames: 2,
    won: 1,
    draw: 1,
    lost: 0,
    goalsFor: 2,
    goalsAgainst: 1,
    goalDifference: 1,
    points: 4,
  },
];

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it('loads the selected venue for the newest season and shows calculated places', async () => {
  vi.stubEnv('DATABASE_URL', 'fixture');
  queries.seasons.mockResolvedValue([2026, 2025]);
  queries.venue.mockResolvedValue(rows);

  render(await CurrentStandings({ code: 'PL', venue: 'away' }));

  expect(queries.venue).toHaveBeenCalledWith('PL', 2026, 'away');
  expect(queries.official).not.toHaveBeenCalled();
  expect(queries.capturedAt).not.toHaveBeenCalled();
  expect(screen.getByText('Сезон 2026/27')).toBeInTheDocument();
  const table = within(screen.getByRole('table', { name: 'Гостевая таблица' }));
  expect(table.getAllByRole('rowheader')[0]).toHaveTextContent('Второй');
  expect(table.getAllByRole('rowheader')[1]).toHaveTextContent('Первый');
  expect(screen.queryByRole('list', { name: 'Зоны турнирной таблицы' })).toBeNull();
});

it('uses an empty state while there are no finished matches for the venue', async () => {
  vi.stubEnv('DATABASE_URL', 'fixture');
  queries.seasons.mockResolvedValue([2026]);
  queries.venue.mockResolvedValue(
    calculateVenueStats([1], [], 'home').map((stats) => ({
      ...stats,
      team: rows[0]?.team,
    })),
  );

  render(await CurrentStandings({ code: 'PL', venue: 'home' }));

  expect(queries.venue).toHaveBeenCalledWith('PL', 2026, 'home');
  expect(
    screen.getByText('Пока нет завершённых матчей для выбранной таблицы'),
  ).toBeInTheDocument();
  expect(screen.queryByRole('table')).toBeNull();
});

it.each([
  {
    label: 'the current standings are absent',
    standings: [],
    message: 'Таблица текущего сезона пока недоступна',
  },
  {
    label: 'the current standings only have preseason rows',
    standings: rows.map((row, index) => ({
      ...row,
      stage: 'REGULAR_SEASON',
      group: null,
      position: index + 1,
      playedGames: 0,
      won: 0,
      draw: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
    })),
    message: 'В таблице пока нет сыгранных матчей',
  },
])('shows an empty state when $label', async ({ standings, message }) => {
  vi.stubEnv('DATABASE_URL', 'fixture');
  queries.seasons.mockResolvedValue([2026, 2025]);
  queries.official.mockResolvedValue(standings);

  render(await CurrentStandings({ code: 'PL', venue: 'all' }));

  expect(queries.official).toHaveBeenCalledExactlyOnceWith('PL', 2026);
  expect(queries.venue).not.toHaveBeenCalled();
  expect(screen.getByText(message)).toBeInTheDocument();
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.queryByRole('list', { name: 'Зоны турнирной таблицы' })).toBeNull();
});

it.each([
  { code: 'PL', stage: 'REGULAR_SEASON', group: 'Matchday', headings: [] },
  {
    code: 'CL',
    stage: 'LEAGUE_STAGE',
    group: 'League phase',
    headings: ['Общий этап'],
  },
] as const)(
  'shows one table with the expected stage heading for $code',
  async ({ code, stage, group, headings }) => {
    vi.stubEnv('DATABASE_URL', 'fixture');
    queries.seasons.mockResolvedValue([2026]);
    queries.official.mockResolvedValue(
      rows.map((row, index) => ({
        ...row,
        stage,
        group: index === 0 ? group : null,
        position: index + 1,
      })),
    );

    render(await CurrentStandings({ code, venue: 'all' }));

    const table = within(screen.getByRole('table', { name: 'Турнирная таблица' }));
    expect(table.getAllByRole('rowheader')).toHaveLength(2);
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(
      screen
        .queryAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(headings);
  },
);

it('keeps separate standings for actual group-stage groups', async () => {
  vi.stubEnv('DATABASE_URL', 'fixture');
  queries.seasons.mockResolvedValue([2023]);
  queries.official.mockResolvedValue(
    rows.map((row, index) => ({
      ...row,
      stage: 'GROUP_STAGE',
      group: index === 0 ? 'GROUP_A' : 'GROUP_B',
      position: 1,
    })),
  );

  render(await CurrentStandings({ code: 'CL', venue: 'all' }));

  const groupA = within(
    screen.getByRole('table', { name: 'Турнирная таблица. Группа A' }),
  );
  const groupB = within(
    screen.getByRole('table', { name: 'Турнирная таблица. Группа B' }),
  );
  expect(groupA.getByRole('rowheader')).toHaveTextContent('Первый');
  expect(groupB.getByRole('rowheader')).toHaveTextContent('Второй');
});

it('uses the official snapshot time for the selected competition and season', async () => {
  vi.stubEnv('DATABASE_URL', 'fixture');
  queries.seasons.mockResolvedValue([2026, 2025]);
  queries.official.mockResolvedValue(
    rows.map((row, index) => ({
      ...row,
      stage: 'REGULAR_SEASON',
      group: null,
      position: index + 1,
    })),
  );
  const capturedAt = new Date(Date.now() - 9 * 3_600_000);
  queries.capturedAt.mockResolvedValueOnce(capturedAt);

  render(await CurrentStandings({ code: 'PL', venue: 'all' }));

  expect(queries.capturedAt).toHaveBeenCalledExactlyOnceWith('PL', 2026);
  const warning = screen.getByRole('status');
  expect(warning).toHaveTextContent('Таблица могла устареть.');
  expect(within(warning).getByRole('time')).toHaveAttribute(
    'datetime',
    capturedAt.toISOString(),
  );
});
