import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import { useFavoriteTeams } from '@/lib/football/favorite-teams';

import { StandingsTable } from './standings-table';

it('sorts by points without changing official places or qualification zones', async () => {
  const openingStats = {
    playedGames: 3,
    won: 2,
    draw: 0,
    lost: 1,
    goalsFor: 4,
    goalsAgainst: 3,
    goalDifference: 1,
  };
  const rows = [
    {
      ...openingStats,
      position: 1,
      teamId: 1,
      points: 6,
      team: { name: 'Первый клуб', shortName: 'Первый', crest: null },
    },
    {
      ...openingStats,
      position: 2,
      teamId: 2,
      points: 6,
      team: { name: 'Второй клуб', shortName: 'Второй', crest: null },
    },
    {
      ...openingStats,
      position: 3,
      teamId: 3,
      won: 1,
      lost: 2,
      points: 3,
      team: { name: 'Третий клуб', shortName: 'Третий', crest: null },
    },
  ];
  render(
    <StandingsTable
      rows={rows}
      caption="Турнирная таблица"
      zones={[{ from: 1, to: 1, label: 'Лига чемпионов', zone: 'ucl' }]}
    />,
  );
  const table = within(screen.getByRole('table', { name: 'Турнирная таблица' }));
  const names = () =>
    table.getAllByRole('rowheader').map((header) => header.textContent);
  const pointsButton = table.getByRole('button', { name: 'О — Очки' });
  const pointsHeader = table.getByRole('columnheader', { name: 'Очки' });

  expect(names()).toEqual(['Первый', 'Второй', 'Третий']);
  await userEvent.click(pointsButton);

  expect(pointsHeader).toHaveAttribute('aria-sort', 'descending');
  expect(names()).toEqual(['Первый', 'Второй', 'Третий']);

  await userEvent.click(pointsButton);
  expect(pointsHeader).toHaveAttribute('aria-sort', 'ascending');
  expect(names()).toEqual(['Третий', 'Первый', 'Второй']);
  const third = table.getByRole('row', { name: /Третий/ });
  const first = table.getByRole('row', { name: /Первый/ });
  expect(within(third).getAllByRole('cell')[0]).toHaveTextContent(/^3$/);
  expect(within(first).getAllByRole('cell')[0]).toHaveTextContent('Лига чемпионов');

  try {
    act(() => useFavoriteTeams.setState({ hydrated: true, teamIds: [3] }));
    expect(within(third).getByText('В избранном')).toBeInTheDocument();
    expect(within(first).queryByText('В избранном')).toBeNull();
    expect(table.getAllByRole('rowheader')[0]).toHaveTextContent('Третий');
    expect(within(third).getAllByRole('cell')[0]).toHaveTextContent(/^3$/);
    expect(within(third).getByRole('link')).toHaveAccessibleName('Третий клуб');
    act(() => {
      useFavoriteTeams.getState().removeTeam(3);
    });
    expect(within(third).queryByText('В избранном')).toBeNull();
  } finally {
    act(() => useFavoriteTeams.setState(useFavoriteTeams.getInitialState()));
  }
});

it('toggles detailed columns and returns to place sorting when that column is hidden', async () => {
  render(<StandingsTable rows={[]} caption="Турнирная таблица" zones={[]} />);
  const user = userEvent.setup();
  const views = within(screen.getByRole('radiogroup', { name: 'Колонки таблицы' }));
  const wins = screen.getByRole('columnheader', { name: 'Победы' });
  const points = screen.getByRole('columnheader', { name: 'Очки' });

  expect(views.getByRole('radio', { name: 'Кратко' })).toBeChecked();
  expect(wins).toHaveClass('hidden', 'sm:table-cell');
  expect(points).not.toHaveClass('hidden');

  await user.click(views.getByRole('radio', { name: 'Все колонки' }));
  expect(wins).not.toHaveClass('hidden');
  await user.click(screen.getByRole('button', { name: 'В — Победы' }));
  expect(wins).toHaveAttribute('aria-sort', 'descending');

  await user.click(views.getByRole('radio', { name: 'Кратко' }));
  expect(wins).toHaveClass('hidden', 'sm:table-cell');
  expect(wins).not.toHaveAttribute('aria-sort');
  expect(screen.getByRole('columnheader', { name: 'Место' })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
});
