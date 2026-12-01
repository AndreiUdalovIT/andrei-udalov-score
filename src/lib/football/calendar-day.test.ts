import { describe, expect, it } from 'vitest';

import {
  calendarDayFormatter,
  isCalendarDay,
  shiftCalendarDay,
} from './calendar-day';

describe('calendar day', () => {
  it('uses the visitor’s date when the same kickoff crosses a UTC boundary', () => {
    const kickoff = new Date('2026-12-01T00:30:00Z');
    expect(calendarDayFormatter('America/Los_Angeles').format(kickoff)).toBe(
      '2026-11-30',
    );
    expect(calendarDayFormatter('Europe/Moscow').format(kickoff)).toBe('2026-12-01');
  });

  it('falls back to UTC for an unknown zone', () => {
    const kickoff = new Date('2026-11-30T23:00:00Z');
    expect(calendarDayFormatter('invalid/time-zone').format(kickoff)).toBe(
      '2026-11-30',
    );
  });

  it('validates direct links as real dates and rejects repeated parameters', () => {
    expect(isCalendarDay('2028-02-29')).toBe(true);
    expect(isCalendarDay('2026-02-29')).toBe(false);
    expect(isCalendarDay('2026-2-01')).toBe(false);
    expect(isCalendarDay(['2026-11-30', '2026-12-01'])).toBe(false);
  });

  it('moves between calendar days independently of the time zone', () => {
    expect(shiftCalendarDay('2026-03-29', 1)).toBe('2026-03-30');
    expect(shiftCalendarDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftCalendarDay('2028-03-01', -1)).toBe('2028-02-29');
  });
});
