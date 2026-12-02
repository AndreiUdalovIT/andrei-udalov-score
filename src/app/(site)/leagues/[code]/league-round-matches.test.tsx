import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { LeagueRoundMatches } from './league-round-matches';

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
  getCompetitionMatches: mocks.matches,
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
  matchday: number,
  kickoff: string,
  stage = 'REGULAR_SEASON',
) {
  return {
    id,
    matchday,
    stage,
    utcDate: new Date(kickoff),
    status: 'FINISHED',
    homeTeam: { name: 'Хозяева' },
    awayTeam: { name: 'Гости' },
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
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it('keeps rescheduled matches in their original round and groups them by local date', async () => {
  const { container } = render(await LeagueRoundMatches({ code: 'PL', round: '1' }));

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

it.each([{ round: undefined }, { round: '2' }, { round: ['1', '3'] }])(
  'uses the current round when the requested round is unavailable ($round)',
  async ({ round }) => {
    render(await LeagueRoundMatches({ code: 'PL', round }));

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

  render(await LeagueRoundMatches({ code: 'CL', round: '3' }));

  expect(screen.getByRole('link')).toHaveAttribute('href', '/matches/31');
});
