import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import { domesticLeagueClubModelVersion } from '@/lib/config/model-predictions';

import { MatchForecast } from './match-forecast';

const lookup = vi.hoisted(() => vi.fn());

vi.mock('@/server/queries/predictions', () => ({
  getMatchPredictionAssessment: lookup,
}));

const kickoffAt = new Date('2026-12-10T20:00:00Z');
const dataCutoff = new Date('2026-12-09T12:00:00Z');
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
    dataCutoff,
    modelVersion: domesticLeagueClubModelVersion,
    homeTeamId: 57,
    awayTeamId: 61,
    expectedGoals: { home: 1.7, away: 0.85, lowData: false },
    probabilities: {
      outcomes: { home: 0.54, draw: 0.25, away: 0.21 },
      favorite: 'home',
      over25: 0.62,
      bothTeamsToScore: 0.48,
      topScores: [{ homeGoals: 1, awayGoals: 0, probability: 0.4 }],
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

it('explains the saved model, data cutoff, most likely outcome and exact score', async () => {
  lookup.mockResolvedValue(published);

  render(await MatchForecast({ match }));

  const summary = screen.getByText('Как рассчитан прогноз');
  const details = summary.closest('details')!;
  expect(details).not.toHaveAttribute('open');
  const heatmap = screen.getByRole('region', { name: 'Вероятности точного счёта' });
  const score = /^1 : 0 · 40\s*%$/;
  expect(within(heatmap).getByText('Самый вероятный счёт')).toBeVisible();
  expect(within(heatmap).getByText(score)).toBeVisible();

  await userEvent.click(summary);
  expect(details).toHaveAttribute('open');
  expect(within(details).getByText(/с учётом силы соперников/)).toBeVisible();
  expect(within(details).getByText('Победа хозяев · 54%')).toBeVisible();
  expect(within(details).getByText(score)).toBeVisible();
  expect(within(details).getByText(domesticLeagueClubModelVersion)).toBeVisible();
  expect(
    within(details).getByRole('link', { name: 'Как работает модель' }),
  ).toHaveAttribute('href', '/predictions?tab=method#model-pipeline');
  expect(details.querySelector('time')).toHaveAttribute(
    'datetime',
    dataCutoff.toISOString(),
  );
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
    expect(
      screen.getByText(
        'Сохранённый прогноз относится к другому времени начала или другим участникам.',
      ),
    ).toBeVisible();
    expect(screen.queryByText('54%')).not.toBeInTheDocument();
    view.unmount();
  }
});

it('handles an unknown opponent without loading a forecast', async () => {
  render(await MatchForecast({ match: { ...match, awayTeamId: null } }));

  expect(lookup).not.toHaveBeenCalled();
  expect(screen.getByText('Пара команд ещё не определена.')).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it.each([
  ['TIMED', 'Предматчевый прогноз пока не опубликован.'],
  ['FINISHED', 'Для этой встречи нет сохранённого предматчевого прогноза.'],
] as const)('explains a missing forecast for %s', async (status, reason) => {
  lookup.mockResolvedValue(null);
  render(await MatchForecast({ match: { ...match, status } }));

  expect(screen.getByText(reason)).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it.each([
  ['POSTPONED', 'Матч перенесён. Прогноз привязан ко времени начала встречи.'],
  ['CANCELLED', 'Матч отменён.'],
] as const)('explains %s without loading the forecast', async (status, reason) => {
  render(await MatchForecast({ match: { ...match, status } }));

  expect(lookup).not.toHaveBeenCalled();
  expect(screen.getByText(reason)).toBeVisible();
});
