import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import type { MatchFormGame } from '@/server/queries/matches';

import { MatchFormPanel } from './match-form-panel';

const homeGame: MatchFormGame = {
  id: 10,
  kickoff: '2026-12-01T18:00:00Z',
  opponent: 'Everton',
  venue: 'home',
  goalsFor: 2,
  goalsAgainst: 0,
  result: 'W',
};
const otherGame: MatchFormGame = { ...homeGame, id: 12, opponent: 'Fulham' };
const awayGame: MatchFormGame = {
  ...homeGame,
  id: 11,
  opponent: 'Chelsea',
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
        name: 'Arsenal',
        history: { all: [awayGame, homeGame], home: [homeGame], away: [awayGame] },
      }}
      away={{
        name: 'Liverpool',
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
