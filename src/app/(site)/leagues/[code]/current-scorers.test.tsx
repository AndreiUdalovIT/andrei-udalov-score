import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useFavoriteTeams } from '@/lib/football/favorite-teams';

import { CurrentScorers } from './current-scorers';

const queries = vi.hoisted(() => ({
  seasons: vi.fn(),
  scorers: vi.fn(),
  matches: vi.fn(),
}));

vi.mock('@/server/queries/competitions', () => ({
  getCompetitionSeasons: queries.seasons,
}));
vi.mock('@/server/queries/scorers', () => ({
  getCompetitionScorers: queries.scorers,
}));
vi.mock('@/server/queries/matches', () => ({
  getCompetitionMatches: queries.matches,
}));

const team = { id: 64, name: 'Liverpool FC', shortName: 'Liverpool', crest: null };
const rows = [
  {
    playerId: 1,
    playerName: 'Первый игрок',
    team,
    playedMatches: 12,
    goals: 8,
    assists: null,
    penalties: 0,
  },
  {
    playerId: 2,
    playerName: 'Второй игрок',
    team,
    playedMatches: 10,
    goals: 7,
    assists: 0,
    penalties: null,
  },
  {
    playerId: 3,
    playerName: 'Третий игрок',
    team,
    playedMatches: 11,
    goals: 4,
    assists: 3,
    penalties: 1,
  },
];

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'fixture');
  queries.seasons.mockResolvedValue([2026, 2025]);
  queries.scorers.mockResolvedValue(rows);
  queries.matches.mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it('loads the latest season, links clubs and distinguishes unknown values from zero', async () => {
  render(await CurrentScorers({ code: 'PL' }));

  expect(queries.scorers).toHaveBeenCalledExactlyOnceWith('PL', 2026);
  expect(queries.matches).not.toHaveBeenCalled();
  const table = within(
    screen.getByRole('table', { name: 'Бомбардиры сезона 2026/27' }),
  );
  const first = within(table.getByRole('row', { name: /Первый игрок/ }));
  const second = within(table.getByRole('row', { name: /Второй игрок/ }));
  expect(
    table.getAllByRole('rowheader').map((header) => header.textContent),
  ).toEqual([
    expect.stringContaining('Первый игрок'),
    expect.stringContaining('Второй игрок'),
    expect.stringContaining('Третий игрок'),
  ]);
  expect(first.getByRole('link')).toHaveAttribute('href', '/teams/64');
  expect(first.queryByRole('link', { name: /Первый игрок/ })).toBeNull();
  expect(first.getByRole('cell', { name: 'Нет данных' })).toHaveTextContent('—');
  expect(first.getByRole('cell', { name: '0' })).toHaveTextContent('0');
  expect(second.getByRole('cell', { name: 'Нет данных' })).toHaveTextContent('—');
  expect(second.getByRole('cell', { name: '0' })).toHaveTextContent('0');

  try {
    act(() => useFavoriteTeams.setState({ hydrated: true, teamIds: [team.id] }));
    expect(table.getAllByText('В избранном')).toHaveLength(3);
    expect(first.getByRole('link')).toHaveAttribute('href', '/teams/64');
    act(() => {
      useFavoriteTeams.getState().removeTeam(team.id);
    });
    expect(table.queryAllByText('В избранном')).toHaveLength(0);
  } finally {
    act(() => useFavoriteTeams.setState(useFavoriteTeams.getInitialState()));
  }
});

it('sorts assists in both directions and keeps unknown values after known values', async () => {
  render(await CurrentScorers({ code: 'PL' }));
  const table = within(screen.getByRole('table'));
  const assists = table.getByRole('button', { name: 'Голевые передачи' });
  const user = userEvent.setup();

  await user.click(assists);
  expect(
    table.getByRole('columnheader', { name: 'Голевые передачи' }),
  ).toHaveAttribute('aria-sort', 'descending');
  expect(table.getAllByRole('rowheader')[0]).toHaveTextContent('Третий игрок');
  expect(table.getAllByRole('rowheader').at(-1)).toHaveTextContent('Первый игрок');
  expect(
    table
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell')[0]?.textContent),
  ).toEqual(['1', '2', '3']);

  await user.click(assists);
  expect(
    table.getByRole('columnheader', { name: 'Голевые передачи' }),
  ).toHaveAttribute('aria-sort', 'ascending');
  expect(table.getAllByRole('rowheader')[0]).toHaveTextContent('Второй игрок');
  expect(table.getAllByRole('rowheader').at(-1)).toHaveTextContent('Первый игрок');
});

it.each([
  {
    status: 'TIMED',
    homeGoals: null,
    awayGoals: null,
    message: 'В этом сезоне пока нет голов',
  },
  {
    status: 'FINISHED',
    homeGoals: 0,
    awayGoals: 0,
    message: 'В этом сезоне пока нет голов',
  },
  {
    status: 'FINISHED',
    homeGoals: 1,
    awayGoals: 0,
    message: 'Список бомбардиров пока пуст',
  },
  {
    status: 'FINISHED',
    homeGoals: null,
    awayGoals: null,
    message: 'Список бомбардиров пока пуст',
  },
])(
  'distinguishes empty scorer states for $status with score $homeGoals:$awayGoals',
  async ({ status, homeGoals, awayGoals, message }) => {
    queries.scorers.mockResolvedValue([]);
    queries.matches.mockResolvedValue([{ status, homeGoals, awayGoals }]);
    render(await CurrentScorers({ code: 'PL' }));

    expect(queries.matches).toHaveBeenCalledExactlyOnceWith('PL', 2026);
    expect(screen.getByText(message)).toBeInTheDocument();
  },
);

it('shows unavailable data when there is no configured database', async () => {
  vi.stubEnv('DATABASE_URL', undefined);
  render(await CurrentScorers({ code: 'PL' }));

  expect(queries.seasons).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Данные бомбардиров недоступны',
  );
});

it('shows a loading error without exposing query details', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  queries.scorers.mockRejectedValue(new Error('private database details'));

  render(await CurrentScorers({ code: 'PL' }));

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Не удалось загрузить список бомбардиров',
  );
  expect(log).toHaveBeenCalledExactlyOnceWith(
    'competition scorers could not be loaded',
  );
});
