import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { MatchForecast } from './match-forecast';

const lookup = vi.hoisted(() => vi.fn());

vi.mock('@/server/queries/predictions', () => ({
  getMatchPredictionAssessment: lookup,
}));

const kickoffAt = new Date('2026-12-10T20:00:00Z');
const match = {
  id: 100,
  homeTeamId: 57,
  awayTeamId: 61,
  status: 'TIMED' as const,
  utcDate: kickoffAt,
};

const published = {
  prediction: {
    kickoffAt,
    homeTeamId: 57,
    awayTeamId: 61,
    expectedGoals: { home: 1.7, away: 0.85, lowData: false },
    probabilities: {
      outcomes: { home: 0.54, draw: 0.25, away: 0.21 },
      favorite: 'home',
      over25: 0.62,
      bothTeamsToScore: 0.48,
      probabilities: [
        [0.1, 0.05, 0, 0, 0, 0, 0.06],
        [0.4, 0.39, 0, 0, 0, 0, 0],
      ],
    },
  },
  assessment: null,
};

beforeEach(() => {
  lookup.mockReset();
});

it('shows the saved forecast for the displayed fixture', async () => {
  lookup.mockResolvedValue(published);

  render(await MatchForecast({ match }));

  expect(lookup).toHaveBeenCalledWith(100);
  expect(
    screen.getByRole('heading', { name: 'Предматчевый прогноз' }),
  ).toBeVisible();
  expect(screen.getByText('54%')).toBeVisible();
  expect(screen.getByText('1,70 : 0,85')).toBeVisible();
  expect(screen.getByText('Больше 2,5 гола')).toBeVisible();
  expect(screen.getByText('Обе забьют')).toBeVisible();
  expect(screen.getByText(/^62\s*%$/)).toBeVisible();
  expect(screen.getByText(/^48\s*%$/)).toBeVisible();
});

it('shows score probabilities with the home team on rows and accounts for scores outside the matrix', async () => {
  lookup.mockResolvedValue(published);

  render(await MatchForecast({ match }));

  const table = screen.getByRole('table', { name: 'Вероятности точного счёта' });
  const rows = within(table).getAllByRole('row');
  expect(rows).toHaveLength(8);
  expect(within(rows[2]!).getAllByRole('cell')[1]).toHaveTextContent('5%');
  expect(within(rows[3]!).getAllByRole('cell')[0]).toHaveTextContent('40%');
  expect(within(rows[7]!).getAllByRole('cell')[5]).toHaveTextContent('0%');
  expect(screen.getByText('6+ голов хотя бы у одной команды — 6%')).toBeVisible();
});

it('does not attach a forecast for a different kickoff or participants', async () => {
  for (const change of [
    { kickoffAt: new Date('2026-12-11T20:00:00Z') },
    { awayTeamId: 62 },
  ]) {
    lookup.mockResolvedValue({
      ...published,
      prediction: { ...published.prediction, ...change },
    });
    const view = render(await MatchForecast({ match }));
    expect(screen.getByText('Прогноз для этого матча недоступен')).toBeVisible();
    expect(screen.queryByText('54%')).not.toBeInTheDocument();
    view.unmount();
  }
});

it('handles an unknown opponent without loading a forecast', async () => {
  render(await MatchForecast({ match: { ...match, awayTeamId: null } }));

  expect(lookup).not.toHaveBeenCalled();
  expect(screen.getByText('Прогноз для этого матча недоступен')).toBeVisible();
});
