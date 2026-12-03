import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import { LeagueTrendChart, type LeagueTrendPoint } from './league-trend-chart';

function point(position: number, points: number): LeagueTrendPoint {
  return {
    position,
    points,
    goalsFor: points,
    goalsAgainst: 0,
    capturedAt: '2026-09-01T12:00:00Z',
  };
}

const series = [
  {
    team: { id: 1, name: 'Arsenal' },
    rounds: [point(4, 3), null, point(2, 7), point(1, 10)],
  },
  {
    team: { id: 2, name: 'Chelsea' },
    rounds: [point(5, 1), point(3, 4), point(4, 4), point(3, 7)],
  },
];

it('breaks a team line at a missing tour and shows zero when recorded', async () => {
  render(<LeagueTrendChart series={series} teamCount={20} />);

  const chart = screen.getByRole('region', { name: 'Динамика по турам' });
  const path = chart.querySelector('path[data-team-id="1"]');
  expect(path?.getAttribute('d')?.match(/[ML]/g)).toEqual(['M', 'M', 'L']);
  expect(
    within(chart).getByRole('button', { name: 'Следующий тур на графике' }),
  ).toBeDisabled();

  const user = userEvent.setup();
  await user.click(within(chart).getByRole('radio', { name: 'Пропущено' }));
  expect(
    within(screen.getByLabelText('Значения за тур 4')).getAllByText('0'),
  ).toHaveLength(2);
});

it('switches the metric and keeps missing values visible when moving between tours', async () => {
  render(<LeagueTrendChart series={series} teamCount={20} />);

  const user = userEvent.setup();
  await user.click(screen.getByRole('radio', { name: 'Очки' }));
  expect(
    within(screen.getByLabelText('Значения за тур 4')).getByText('10'),
  ).toBeInTheDocument();

  const previous = screen.getByRole('button', { name: 'Предыдущий тур на графике' });
  await user.click(previous);
  await user.click(previous);
  const values = within(screen.getByLabelText('Значения за тур 2'));
  expect(values.getByText('Нет данных')).toBeInTheDocument();
  expect(values.getByText('4')).toBeInTheDocument();
});
