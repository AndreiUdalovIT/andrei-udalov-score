import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { MatchStandings } from './match-standings';

const queries = vi.hoisted(() => ({ snapshot: vi.fn(), current: vi.fn() }));

vi.mock('@/server/queries/standings', () => ({
  getPrematchStandingsSnapshot: queries.snapshot,
  getCompetitionStandings: queries.current,
}));

const kickoff = new Date('2026-12-10T20:00:00Z');
const arsenalCrest = 'https://crests.football-data.org/57.png';
const props = {
  match: {
    competition: { code: 'PL' },
    season: 2026,
    utcDate: kickoff,
    homeTeamId: 57,
    awayTeamId: 61,
    homeTeam: { crest: arsenalCrest },
    awayTeam: { crest: null },
  },
  homeName: 'Arsenal',
  awayName: 'Chelsea',
};

beforeEach(() => {
  queries.snapshot.mockReset();
  queries.current.mockReset();
});

it('shows team positions and the capture time for an official prematch snapshot', async () => {
  const capturedAt = new Date('2026-12-10T09:00:00Z');
  queries.snapshot.mockResolvedValue({
    capturedAt,
    rows: [
      {
        teamId: 61,
        position: 5,
        playedGames: 12,
        points: 21,
        stage: 'REGULAR_SEASON',
      },
      {
        teamId: 57,
        position: 1,
        playedGames: 12,
        points: 29,
        stage: 'REGULAR_SEASON',
      },
    ],
  });
  const view = render(await MatchStandings(props));
  expect(queries.snapshot).toHaveBeenCalledWith('PL', 2026, [57, 61], kickoff);
  expect(queries.current).not.toHaveBeenCalled();
  expect(screen.getByText('Официальная таблица до матча ·')).toBeVisible();
  expect(view.container.querySelector('time')).toHaveAttribute(
    'datetime',
    capturedAt.toISOString(),
  );
  const arsenal = screen.getByRole('rowheader', { name: 'Arsenal' });
  const image = arsenal.querySelector('img');
  expect(decodeURIComponent(image?.getAttribute('src') ?? '')).toContain(
    arsenalCrest,
  );
  expect(
    within(screen.getByRole('rowheader', { name: 'Chelsea' })).getByTitle('Chelsea'),
  ).toHaveAttribute('data-slot', 'team-logo-fallback');

  const cells = within(arsenal.closest('tr')!).getAllByRole('cell');
  expect(cells.map((cell) => cell.textContent)).toEqual(['1', '12', '29']);
  for (const [heading, cell] of [
    ['Место', cells[0]],
    ['Очки', cells[2]],
  ] as const) {
    expect(screen.getByRole('columnheader', { name: heading })).toHaveClass(
      'text-center',
    );
    expect(cell).toHaveClass('text-center');
  }
});

it('labels the same-season fallback and leaves missing standings blank', async () => {
  queries.snapshot.mockResolvedValue(null);
  queries.current.mockResolvedValue([
    {
      teamId: 61,
      position: 4,
      playedGames: 13,
      points: 24,
      stage: 'REGULAR_SEASON',
    },
    { teamId: 57, position: 1, playedGames: 2, points: 4, stage: 'PLAYOFFS' },
  ]);
  const view = render(await MatchStandings(props));
  expect(queries.current).toHaveBeenCalledWith('PL', 2026);
  expect(screen.getByText('Последняя сохранённая таблица сезона')).toBeVisible();
  expect(view.container.querySelector('time')).toBeNull();
  const arsenal = screen.getByRole('rowheader', { name: 'Arsenal' }).closest('tr')!;
  expect(
    within(arsenal)
      .getAllByRole('cell')
      .map((cell) => cell.textContent),
  ).toEqual(['—', '—', '—']);
});
