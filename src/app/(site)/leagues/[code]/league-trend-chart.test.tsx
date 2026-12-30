import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import { LeagueTrendChart, type LeagueTrendPoint } from './league-trend-chart';

function point(position: number, points: number): LeagueTrendPoint {
  return {
    position,
    points,
    playedGames: 4,
    won: 1,
    draw: 1,
    lost: 2,
    goalsFor: points,
    goalsAgainst: 0,
    capturedAt: '2026-09-01T12:00:00Z',
    source: 'official',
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
  ).toHaveAttribute('aria-disabled', 'true');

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

it('compares two clubs at the active round and preserves recorded zeros', async () => {
  render(<LeagueTrendChart series={series} teamCount={20} />);

  const user = userEvent.setup();
  await user.click(
    screen.getByText('Сравнение команд за тур 4', { selector: 'summary' }),
  );
  const table = within(
    screen.getByRole('table', { name: 'Сравнение команд за тур 4' }),
  );
  expect(table.getByRole('columnheader', { name: 'Arsenal' })).toBeVisible();
  expect(table.getByRole('columnheader', { name: 'Chelsea' })).toBeVisible();
  const goalDifference = table.getByRole('row', { name: /Разница голов/ });
  expect(
    within(goalDifference)
      .getAllByRole('cell')
      .map((cell) => cell.textContent),
  ).toEqual(['+10', '+7']);

  const previous = screen.getByRole('button', { name: 'Предыдущий тур на графике' });
  await user.click(previous);
  await user.click(previous);

  const roundTwo = within(
    screen.getByRole('table', { name: 'Сравнение команд за тур 2' }),
  );
  const conceded = roundTwo.getByRole('row', { name: /Пропущено/ });
  const [arsenal, chelsea] = within(conceded).getAllByRole('cell');
  expect(arsenal).toHaveAccessibleName('Нет данных');
  expect(chelsea).toHaveTextContent(/^0$/);
});

it('shows a fixed standings metric without duplicate controls', () => {
  render(
    <LeagueTrendChart
      series={series}
      teamCount={20}
      fixedMetric="points"
      title="Очки нарастающим итогом"
    />,
  );
  const chart = within(
    screen.getByRole('region', { name: 'Очки нарастающим итогом' }),
  );
  expect(
    chart.getByRole('heading', { name: 'Очки нарастающим итогом' }),
  ).toBeVisible();
  expect(chart.queryByRole('radiogroup')).toBeNull();
  expect(chart.queryByText(/^Сравнение команд за тур/)).toBeNull();
  expect(
    within(chart.getByLabelText('Значения за тур 4')).getByText('10'),
  ).toBeVisible();
});

it('plots running points per match on a common scale and keeps unequal samples distinct', async () => {
  render(
    <LeagueTrendChart
      kind="match-pace"
      title="Очки за матч"
      series={[
        { team: { id: 1, name: 'Arsenal' }, values: [0, 1.5, 2] },
        { team: { id: 2, name: 'Chelsea' }, values: [3, 2] },
      ]}
    />,
  );
  const chart = within(screen.getByRole('region', { name: 'Очки за матч' }));
  let values = within(chart.getByLabelText('Значения после матча 3'));
  expect(values.getByText('2,00')).toBeVisible();
  expect(values.getByText('Нет данных')).toBeVisible();
  const user = userEvent.setup();
  await user.click(
    chart.getByRole('button', { name: 'Предыдущий матч на графике' }),
  );
  values = within(chart.getByLabelText('Значения после матча 2'));
  expect(values.getByText('1,50')).toBeVisible();
  expect(values.getByText('2,00')).toBeVisible();
  await user.click(
    chart.getByRole('button', { name: 'Предыдущий матч на графике' }),
  );
  values = within(chart.getByLabelText('Значения после матча 1'));
  expect(values.getByText('0,00')).toBeVisible();
});

it('offers the detailed comparison only when two clubs are selected', () => {
  const { rerender } = render(
    <LeagueTrendChart series={series.slice(0, 1)} teamCount={20} />,
  );
  expect(screen.queryByText(/^Сравнение команд за тур/)).toBeNull();

  const threeClubs = [
    ...series,
    { ...series[0]!, team: { id: 3, name: 'Everton' } },
  ];
  rerender(<LeagueTrendChart series={threeClubs} teamCount={20} />);
  expect(screen.queryByText(/^Сравнение команд за тур/)).toBeNull();
});
