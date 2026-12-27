import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { StaleDataBanner } from './stale-data-banner';

const now = Date.parse('2026-11-09T12:00:00Z');
const message = 'Расписание может быть устаревшим.';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.useRealTimers();
});

it('shows a warning once the displayed data reaches eight hours of age', () => {
  render(
    <StaleDataBanner
      scope="matches:all"
      updatedAt="2026-11-09T04:01:00Z"
      message={message}
    />,
  );
  expect(screen.queryByRole('status')).not.toBeInTheDocument();

  act(() => vi.advanceTimersByTime(60_000));

  expect(screen.getByRole('status')).toHaveTextContent(message);
  expect(screen.getByRole('time')).toHaveAttribute(
    'datetime',
    '2026-11-09T04:01:00Z',
  );
});

it('keeps only the dismissed version of the same scoped dataset hidden', () => {
  const old = '2026-11-09T01:00:00Z';
  const next = '2026-11-09T03:00:00Z';
  const { unmount, rerender: switchScope } = render(
    <StaleDataBanner scope="matches:PL" updatedAt={old} message={message} />,
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'Скрыть уведомление об обновлении' }),
  );
  expect(screen.queryByRole('status')).not.toBeInTheDocument();

  switchScope(
    <StaleDataBanner scope="matches:PD" updatedAt={old} message={message} />,
  );
  expect(screen.getByRole('status')).toBeVisible();
  unmount();

  const { rerender } = render(
    <StaleDataBanner scope="matches:PL" updatedAt={old} message={message} />,
  );
  expect(screen.queryByRole('status')).not.toBeInTheDocument();

  rerender(<StaleDataBanner scope="matches:PD" updatedAt={old} message={message} />);
  expect(screen.getByRole('status')).toBeVisible();

  rerender(
    <StaleDataBanner scope="matches:PL" updatedAt={next} message={message} />,
  );
  expect(screen.getByRole('time')).toHaveAttribute('datetime', next);
});

it('uses a longer freshness threshold for daily data', () => {
  render(
    <StaleDataBanner
      scope="daily"
      updatedAt="2026-11-09T00:00:00Z"
      message="Прогноз мог устареть."
      timestampLabel="Срез данных"
      staleAfterMs={24 * 3_600_000}
    />,
  );
  expect(screen.queryByRole('status')).not.toBeInTheDocument();

  vi.setSystemTime(Date.parse('2026-11-10T00:00:00Z'));
  fireEvent.focus(window);
  expect(screen.getByRole('status')).toHaveTextContent('Срез данных');
});
