import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import { useFavoriteTeams } from '@/lib/football/favorite-teams';
import type { MatchFormGame } from '@/server/queries/matches';

import { MatchFormPanel } from './match-form-panel';

const arsenalCrest = 'https://crests.football-data.org/57.png';
const evertonCrest = 'https://crests.football-data.org/62.png';

const homeGame: MatchFormGame = {
  id: 10,
  kickoff: '2026-12-01T18:00:00Z',
  opponent: { id: 62, name: 'Everton', crest: evertonCrest },
  venue: 'home',
  goalsFor: 2,
  goalsAgainst: 0,
  result: 'W',
};
const otherGame: MatchFormGame = {
  ...homeGame,
  id: 12,
  opponent: { id: 63, name: 'Fulham', crest: null },
};
const awayGame: MatchFormGame = {
  ...homeGame,
  id: 11,
  opponent: { id: 61, name: 'Chelsea', crest: null },
  venue: 'away',
  goalsFor: 0,
  goalsAgainst: 1,
  result: 'L',
};

it('switches both teams between all, home and away results', async () => {
  render(
    <MatchFormPanel
      competition="Premier League"
      home={{
        id: 57,
        name: 'Arsenal',
        crest: arsenalCrest,
        history: { all: [awayGame, homeGame], home: [homeGame], away: [awayGame] },
      }}
      away={{
        id: 64,
        name: 'Liverpool',
        crest: null,
        history: { all: [otherGame], home: [otherGame], away: [] },
      }}
    />,
  );
  expect(screen.getByRole('link', { name: /Chelsea/ })).toHaveAttribute(
    'href',
    '/matches/11',
  );
  expect(screen.getByRole('link', { name: /Everton/ })).toBeVisible();
  expect(screen.getByRole('link', { name: /Fulham/ })).toBeVisible();
  const headingLogo = screen
    .getByRole('heading', { name: 'Arsenal' })
    .querySelector('img');
  const opponentLogo = screen
    .getByRole('link', { name: /Everton/ })
    .querySelector('img');
  expect(decodeURIComponent(headingLogo?.getAttribute('src') ?? '')).toContain(
    arsenalCrest,
  );
  expect(decodeURIComponent(opponentLogo?.getAttribute('src') ?? '')).toContain(
    evertonCrest,
  );
  expect(screen.getByTitle('Liverpool')).toHaveAttribute(
    'data-slot',
    'team-logo-fallback',
  );
  expect(screen.getByTitle('Fulham')).toHaveAttribute(
    'data-slot',
    'team-logo-fallback',
  );

  try {
    act(() => useFavoriteTeams.setState({ hydrated: true, teamIds: [57, 62] }));
    expect(
      screen.getByRole('heading', { name: /Arsenal.*В избранном/ }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: /Everton.*В избранном/ })).toBeVisible();
    expect(
      screen
        .getByRole('link', { name: /Chelsea/ })
        .querySelector('[data-favorite-team]'),
    ).toBeNull();
  } finally {
    act(() => useFavoriteTeams.setState(useFavoriteTeams.getInitialState()));
  }

  await userEvent.click(screen.getByRole('radio', { name: 'Дома' }));
  expect(screen.queryByRole('link', { name: /Chelsea/ })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Everton/ })).toBeVisible();
  expect(screen.getByRole('link', { name: /Fulham/ })).toBeVisible();

  await userEvent.click(screen.getByRole('radio', { name: 'В гостях' }));
  expect(screen.getByRole('link', { name: /Chelsea/ })).toBeVisible();
  expect(
    screen.queryByRole('link', { name: /Everton|Fulham/ }),
  ).not.toBeInTheDocument();
  expect(screen.getByText('Нет завершённых матчей')).toBeVisible();
});
