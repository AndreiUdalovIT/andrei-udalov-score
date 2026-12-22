import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MyTeamCard, MyTeams, type MyTeamCardProps } from './my-team-card';

const arsenal: MyTeamCardProps = {
  team: {
    id: 57,
    name: 'Arsenal',
    crest: 'https://crests.football-data.org/57.png',
  },
  league: { code: 'PL', standing: { position: 18, points: 0 } },
  form: ['W', 'L', 'D', 'W', 'W', 'D'],
  lastMatch: {
    id: 500,
    homeTeam: 'Fulham',
    awayTeam: 'Arsenal',
    score: { home: 0, away: 0 },
    result: 'D',
  },
  nextMatch: {
    id: 501,
    homeTeam: 'Arsenal',
    awayTeam: 'Chelsea',
    kickoff: '2026-12-05T16:30:00Z',
    prediction: { percentages: { home: 51, draw: 23, away: 26 }, favorite: 'home' },
  },
};

describe('MyTeamCard', () => {
  it('shows five recent results and links to a club and both fixtures', () => {
    render(<MyTeamCard {...arsenal} />);
    const clubLink = screen.getByRole('link', { name: 'Arsenal' });
    expect(clubLink).toHaveAttribute('href', '/teams/57');
    expect(clubLink.querySelector('img')).toHaveAttribute('alt', '');
    expect(within(clubLink).getByRole('heading', { name: 'Arsenal' })).toBeVisible();
    expect(screen.getByText(/АПЛ.*18-е место.*0 очк\./)).toBeVisible();
    const form = screen.getByRole('list', { name: /Форма от раннего/ });
    expect(
      within(form)
        .getAllByRole('listitem')
        .map((item) => item.querySelector('[title]')?.getAttribute('title')),
    ).toEqual(['Поражение', 'Ничья', 'Победа', 'Победа', 'Ничья']);
    expect(
      screen.getByRole('link', { name: /Fulham — Arsenal.*0 : 0/ }),
    ).toHaveAttribute('href', '/matches/500');
    const next = screen.getByRole('link', {
      name: /Следующий матч.*Arsenal — Chelsea/,
    });
    expect(next).toHaveAttribute('href', '/matches/501');
    expect(next.querySelector('time')).toHaveAttribute(
      'datetime',
      arsenal.nextMatch?.kickoff,
    );
    expect(within(next).getByText(/Прогноз: победа хозяев 51%/)).toBeInTheDocument();
  });

  it('keeps missing form and fixtures distinguishable from a played draw', () => {
    render(<MyTeamCard {...arsenal} form={[]} lastMatch={null} nextMatch={null} />);
    expect(screen.getByText('Нет данных')).toBeVisible();
    expect(screen.getByText('Нет сыгранных матчей')).toBeVisible();
    expect(screen.getByText('Расписание пока неизвестно')).toBeVisible();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});

describe('MyTeams', () => {
  it('links guests to the leagues and switches to the club list with cards', () => {
    const { rerender } = render(<MyTeams />);
    expect(screen.getByRole('link', { name: 'Смотреть лиги' })).toHaveAttribute(
      'href',
      '/leagues',
    );
    expect(
      screen.queryByRole('list', { name: 'Карточки команд' }),
    ).not.toBeInTheDocument();

    rerender(<MyTeams cards={[arsenal]} />);
    const list = screen.getByRole('list', { name: 'Карточки команд' });
    expect(within(list).getByRole('heading', { name: 'Arsenal' })).toBeVisible();
    expect(
      screen.queryByRole('link', { name: 'Смотреть лиги' }),
    ).not.toBeInTheDocument();
  });
});
