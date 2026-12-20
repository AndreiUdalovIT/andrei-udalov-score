import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { UnexpectedMatch } from '@/server/queries/accuracy-metrics';

import { AccuracyUnexpectedResults } from './accuracy-unexpected-results';

const match: UnexpectedMatch = {
  matchId: 100,
  competitionCode: 'CL',
  kickoffAt: new Date('2026-10-03T12:00:00Z'),
  outcome: 'draw',
  probability: 0.09,
  homeGoals: 1,
  awayGoals: 1,
  homeTeam: { id: 57, name: 'Arsenal FC', shortName: 'Arsenal', crest: null },
  awayTeam: { id: 61, name: 'Chelsea FC', shortName: 'Chelsea', crest: null },
};

describe('AccuracyUnexpectedResults', () => {
  it('shows the evaluated score, actual outcome probability, tournament and match link', () => {
    render(
      <AccuracyUnexpectedResults
        results={{
          probabilityThreshold: 0.2,
          count: 1,
          rate: 0.1,
          matches: [match],
        }}
        matches={[match]}
        sampleSize={10}
      />,
    );
    const section = screen.getByRole('region', {
      name: 'Самые неожиданные результаты',
    });
    expect(within(section).getByText('1 из 10')).toBeVisible();
    const link = within(section).getByRole('link');
    expect(link).toHaveAttribute('href', '/matches/100');
    expect(link).toHaveAccessibleName(/Арсенал|Arsenal/);
    expect(link).toHaveAccessibleName(/Chelsea/);
    expect(link).toHaveAccessibleName(/Счёт за 90 минут 1:1/);
    expect(link).toHaveAccessibleName(/Модель давала 9\s*% на Х/);
    expect(within(link).getByText('Лига чемпионов')).toBeVisible();
  });

  it('keeps additional results available and shows the empty state when none occurred', () => {
    const matches = Array.from({ length: 6 }, (_, index) => ({
      ...match,
      matchId: 100 + index,
    }));
    const { container, rerender } = render(
      <AccuracyUnexpectedResults
        results={{ probabilityThreshold: 0.2, count: 6, rate: 0.6, matches }}
        matches={matches}
        sampleSize={10}
      />,
    );
    const details = container.querySelector('details');
    expect(details).not.toHaveAttribute('open');
    expect(within(details!).getByRole('link', { hidden: true })).toHaveAttribute(
      'href',
      '/matches/105',
    );
    fireEvent.click(screen.getByText('Ещё 1'));
    expect(details).toHaveAttribute('open');
    rerender(
      <AccuracyUnexpectedResults
        results={{ probabilityThreshold: 0.2, count: 0, rate: 0, matches: [] }}
        matches={[]}
        sampleSize={10}
      />,
    );
    expect(
      screen.getByText('За этот период неожиданных результатов нет'),
    ).toBeVisible();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
