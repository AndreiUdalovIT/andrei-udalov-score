import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';

import type { MatchRowProps } from '@/components/football/match-row';

import { CalendarDaySummary } from './calendar-day-summary';

const prediction = {
  percentages: { home: 50, draw: 30, away: 20 },
  favorite: 'home',
  outcome: 'home',
} as const;

it('counts only assessed finished predictions and preserves missing assessments', () => {
  const matches: Pick<MatchRowProps, 'status' | 'prediction'>[] = [
    { status: 'FINISHED', prediction },
    { status: 'FINISHED', prediction: { ...prediction, outcome: 'draw' } },
    { status: 'FINISHED', prediction: { ...prediction, outcome: null } },
    { status: 'FINISHED', prediction: null },
    { status: 'TIMED', prediction: { ...prediction, outcome: undefined } },
    { status: 'IN_PLAY', prediction },
    { status: 'POSTPONED', prediction: null },
  ];
  render(<CalendarDaySummary matches={matches} />);
  const summary = screen.getByRole('region', { name: 'Итоги прогнозов за день' });
  expect(within(summary).getByText('Завершено 4 из 7')).toBeVisible();
  expect(within(summary).getByText('1 из 2')).toBeVisible();
  expect(within(summary).getByText(/50\s*%/)).toBeVisible();
  expect(within(summary).getByText('Без оценки: 2')).toBeVisible();
});

it('does not present a zero-accuracy result when no finished forecast can be evaluated', () => {
  render(
    <CalendarDaySummary matches={[{ status: 'FINISHED', prediction: null }]} />,
  );
  const summary = screen.getByRole('region', { name: 'Итоги прогнозов за день' });
  expect(within(summary).getByText('Нет оценённых прогнозов')).toBeVisible();
  expect(within(summary).getByText('Без оценки: 1')).toBeVisible();
  expect(within(summary).queryByText(/0\s*%/)).toBeNull();
});

it('hides the summary before any match has finished', () => {
  render(<CalendarDaySummary matches={[{ status: 'TIMED', prediction }]} />);
  expect(
    screen.queryByRole('region', { name: 'Итоги прогнозов за день' }),
  ).toBeNull();
});
