import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { useFavoriteMatchFilter } from '@/lib/football/favorite-matches';
import { useFavoriteTeams } from '@/lib/football/favorite-teams';

import { MatchDayGroupsView, type MatchDayGroup } from './match-day-groups-view';

const prediction = {
  percentages: { home: 50, draw: 30, away: 20 },
  favorite: 'home',
  outcome: 'home',
} as const;

const groups: MatchDayGroup[] = [
  {
    code: 'PL',
    emblem: null,
    matches: [
      {
        id: 1,
        homeTeamId: 1,
        awayTeamId: 2,
        status: 'FINISHED',
        prediction: null,
        content: 'Матч АПЛ 1',
      },
      {
        id: 2,
        homeTeamId: 3,
        awayTeamId: 4,
        status: 'FINISHED',
        prediction,
        content: 'Матч АПЛ 2',
      },
    ],
  },
  {
    code: 'CL',
    emblem: null,
    matches: [
      {
        id: 3,
        homeTeamId: 5,
        awayTeamId: 6,
        status: 'FINISHED',
        prediction,
        content: 'Матч ЛЧ 1',
      },
      {
        id: 4,
        homeTeamId: 7,
        awayTeamId: 6,
        status: 'TIMED',
        prediction: null,
        content: 'Матч ЛЧ 2',
      },
    ],
  },
];

beforeEach(() => {
  useFavoriteTeams.setState({ hydrated: true, teamIds: [6] });
  useFavoriteMatchFilter.setState({ onlyFavorites: false });
});

afterEach(() => {
  act(() => {
    useFavoriteTeams.setState(useFavoriteTeams.getInitialState());
    useFavoriteMatchFilter.setState(useFavoriteMatchFilter.getInitialState());
  });
});

it('prioritizes tournament groups with favorites but preserves match order', () => {
  render(<MatchDayGroupsView groups={groups} />);
  expect(
    screen.getAllByRole('region').map((region) => region.getAttribute('aria-label')),
  ).toEqual(['Лига чемпионов', 'АПЛ']);
  expect(
    within(screen.getByRole('region', { name: 'Лига чемпионов' }))
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  ).toEqual(['Матч ЛЧ 1', 'Матч ЛЧ 2']);

  act(() => useFavoriteTeams.getState().setTeamIds([1, 6]));
  expect(
    screen.getAllByRole('region').map((region) => region.getAttribute('aria-label')),
  ).toEqual(['АПЛ', 'Лига чемпионов']);
});

it('filters both home and away teams and recalculates the day summary', () => {
  const { rerender } = render(<MatchDayGroupsView groups={groups} showSummary />);
  const filter = screen.getByRole('switch', { name: 'Только мои команды' });
  expect(screen.getByText('Завершено 3 из 4')).toBeVisible();

  fireEvent.click(filter);
  expect(filter).toBeChecked();
  expect(screen.queryByRole('region', { name: 'АПЛ' })).toBeNull();
  expect(screen.getByText('Завершено 1 из 2')).toBeVisible();

  act(() => useFavoriteTeams.getState().setTeamIds([1]));
  expect(screen.getByText('Матч АПЛ 1')).toBeVisible();
  expect(screen.queryByText('Матч АПЛ 2')).toBeNull();

  rerender(<MatchDayGroupsView groups={[]} empty={<p>В этот день матчей нет</p>} />);
  expect(screen.getByText('Матчей избранных команд нет')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Показать все матчи' }));
  expect(filter).not.toBeChecked();
  expect(screen.getByText('В этот день матчей нет')).toBeVisible();
});

it('keeps the filter reversible when there are no selected teams', () => {
  useFavoriteTeams.setState({ teamIds: [] });
  render(<MatchDayGroupsView groups={groups} />);
  const filter = screen.getByRole('switch', { name: 'Только мои команды' });
  fireEvent.click(filter);
  expect(screen.getByText('У вас пока нет избранных команд')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Показать все матчи' }));
  expect(screen.getByRole('region', { name: 'АПЛ' })).toBeVisible();
  expect(screen.getByRole('region', { name: 'Лига чемпионов' })).toBeVisible();
});
