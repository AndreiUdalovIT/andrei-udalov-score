import { render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { calculateVenueStats } from '@/lib/football/venue-stats';

import { CurrentStandings } from './current-standings';

const queries = vi.hoisted(() => ({
  seasons: vi.fn(),
  official: vi.fn(),
  venue: vi.fn(),
}));

vi.mock('@/server/queries/competitions', () => ({
  getCompetitionSeasons: queries.seasons,
}));
vi.mock('@/server/queries/standings', () => ({
  getCompetitionStandings: queries.official,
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
