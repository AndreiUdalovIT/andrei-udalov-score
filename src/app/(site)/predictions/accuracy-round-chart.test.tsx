import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { AccuracyRound } from '@/server/queries/accuracy-metrics';

import { AccuracyRoundChart } from './accuracy-round-chart';

const rounds: AccuracyRound[] = [
  {
    matchday: 2,
    sampleSize: 2,
    correctCount: 1,
    accuracy: 0.5,
    alwaysHomeAccuracy: 0,
  },
  {
    matchday: 3,
    sampleSize: 2,
    correctCount: 2,
    accuracy: 1,
    alwaysHomeAccuracy: 0.5,
  },
  {
    matchday: 5,
    sampleSize: 1,
    correctCount: 0,
    accuracy: 0,
    alwaysHomeAccuracy: 1,
  },
];

describe('AccuracyRoundChart', () => {
  it('shows only evaluated rounds, leaves gaps and allows selecting earlier rounds', () => {
    const { container } = render(
      <AccuracyRoundChart rounds={rounds} sampleSize={6} allTournaments />,
    );
    expect(screen.getByText(/На графике 5 из 6/)).toBeVisible();
    expect(screen.getByText(/Разрывы на графике/)).toBeVisible();
    const line = container.querySelector('[data-series="accuracy"]');
    expect(line?.getAttribute('d')?.match(/M /g)).toHaveLength(2);
    expect(line?.getAttribute('d')?.match(/L /g)).toHaveLength(1);
    expect(screen.getByText('Тур 5')).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Следующий тур точности' }),
    ).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Предыдущий тур точности' }));
    expect(screen.getByText('Тур 3')).toBeVisible();
    const details = screen.getByLabelText('Значения за тур 3');
    expect(within(details).getByText('2 из 2')).toBeVisible();
    expect(within(details).getByText(/100\s*%/)).toBeVisible();
    expect(within(details).getByText(/50\s*%/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Предыдущий тур точности' }));
    expect(screen.getByText('Тур 2')).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Предыдущий тур точности' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('explains why the chart is empty when no numbered rounds can be evaluated', () => {
    render(<AccuracyRoundChart rounds={[]} sampleSize={3} allTournaments={false} />);
    expect(screen.getByText(/нет оценённых матчей с номером тура/)).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
