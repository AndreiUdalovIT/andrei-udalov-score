import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useFavoriteTeams } from '@/lib/football/favorite-teams';

import { MatchRow, type MatchRowProps } from './match-row';

const kickoff = '2026-11-30T16:30:00Z';
const match: MatchRowProps = {
  id: 560642,
  status: 'TIMED',
  kickoff,
  homeTeam: { name: 'Arsenal FC', shortName: 'Arsenal', favorite: true },
  awayTeam: { name: 'Chelsea FC', shortName: 'Chelsea' },
  homeGoals: null,
  awayGoals: null,
};
const prediction = {
  percentages: { home: 38, draw: 24, away: 38 },
  favorite: 'away',
} as const;

describe('MatchRow', () => {
  it('links to the match with the local kickoff, clubs and favorite marker', () => {
    const { container } = render(<MatchRow {...match} prediction={prediction} />);
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/matches/560642');
    expect(screen.getByText('Arsenal')).toBeInTheDocument();
    expect(screen.getByText('Chelsea')).toBeInTheDocument();
    expect(screen.getByText('В избранном')).toBeInTheDocument();
    for (const time of container.querySelectorAll('time')) {
      expect(time).toHaveAttribute('datetime', kickoff);
      expect(time).toHaveTextContent(
        new Date(kickoff).toLocaleString('ru-RU', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      );
    }
    expect(container.querySelector('time')).not.toBeNull();
    expect(screen.getAllByTitle('Прогноз до матча')).toHaveLength(2);
    expect(container.querySelector('[data-verdict]')).toBeNull();
  });

  it('updates favorite markers for both teams when the saved selection changes', () => {
    const { container } = render(
      <MatchRow
        {...match}
        homeTeam={{ id: 901, name: 'Arsenal' }}
        awayTeam={{ id: 902, name: 'Chelsea' }}
      />,
    );

    const marker = '[data-favorite-team]';
    const home = screen.getByText('Arsenal').parentElement!;
    const away = screen.getByText('Chelsea').parentElement!;
    expect(container.querySelector(marker)).toBeNull();

    try {
      act(() => useFavoriteTeams.setState({ hydrated: true, teamIds: [902] }));
      expect(home.querySelector(marker)).toBeNull();
      expect(away.querySelector(marker)).toBeInTheDocument();

      act(() => useFavoriteTeams.getState().addTeam(901));
      expect(container.querySelectorAll(marker)).toHaveLength(2);

      act(() => {
        useFavoriteTeams.getState().removeTeam(902);
      });
      expect(home.querySelector(marker)).toBeInTheDocument();
      expect(away.querySelector(marker)).toBeNull();
    } finally {
      act(() => useFavoriteTeams.setState(useFavoriteTeams.getInitialState()));
    }
  });

  it('keeps a knockout fixture with an unknown opponent and no prediction', () => {
    render(<MatchRow {...match} awayTeam={null} />);
    expect(screen.getByText('Команда не определена')).toBeInTheDocument();
    expect(screen.getByText('Без прогноза')).toBeInTheDocument();
  });

  it('shows a zero live score and dims the bar without showing a verdict', () => {
    const { container } = render(
      <MatchRow
        {...match}
        status="IN_PLAY"
        statusNote="на 19:30"
        homeGoals={0}
        awayGoals={1}
        prediction={{ ...prediction, outcome: 'away' }}
      />,
    );
    expect(screen.getByText('Счёт 0:1')).toBeInTheDocument();
    expect(screen.getAllByText('Идёт').length).toBeGreaterThan(0);
    expect(screen.getAllByText('на 19:30').length).toBeGreaterThan(0);
    expect(container.querySelector('.opacity-45')).toBeInTheDocument();
    expect(container.querySelector('[data-verdict]')).toBeNull();
  });

  it('uses the assessed 90-minute outcome with a different displayed score', () => {
    const { container, rerender } = render(
      <MatchRow
        {...match}
        status="FINISHED"
        homeGoals={2}
        awayGoals={3}
        prediction={{ ...prediction, outcome: 'draw' }}
      />,
    );

    expect(screen.getByText('Счёт 2:3')).toBeInTheDocument();
    expect(container.querySelector('[data-verdict="miss"]')).toBeInTheDocument();
    expect(container.querySelector('[data-verdict="hit"]')).toBeNull();

    rerender(
      <MatchRow
        {...match}
        status="FINISHED"
        homeGoals={2}
        awayGoals={3}
        prediction={{ ...prediction, outcome: 'away' }}
      />,
    );
    expect(container.querySelector('[data-verdict="hit"]')).toBeInTheDocument();
  });

  it.each(['TIMED', 'POSTPONED', 'CANCELLED'] as const)(
    'does not surface a saved score on a %s fixture',
    (status) => {
      render(<MatchRow {...match} status={status} homeGoals={2} awayGoals={0} />);
      expect(screen.queryByText('Счёт 2:0')).toBeNull();
    },
  );

  it('does not give a verdict for an awarded result or show an incomplete score', () => {
    const { container } = render(
      <MatchRow
        {...match}
        status="AWARDED"
        homeGoals={1}
        awayGoals={null}
        prediction={{ ...prediction, outcome: 'away' }}
      />,
    );
    expect(screen.getAllByText('Завершён')).toHaveLength(2);
    expect(screen.queryByText(/^Счёт/)).toBeNull();
    expect(container.querySelector('[data-verdict]')).toBeNull();
  });
});
