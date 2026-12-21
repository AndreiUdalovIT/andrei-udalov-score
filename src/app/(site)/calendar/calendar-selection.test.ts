import { describe, expect, it } from 'vitest';

import { calendarDayFormatter } from '@/lib/football/calendar-day';

import {
  calendarHref,
  calendarMonth,
  calendarWeek,
  groupCalendarMatches,
  selectCalendar,
  shiftCalendarMonth,
} from './calendar-selection';

const today = '2026-12-21';

describe('calendar selection', () => {
  it('preserves a valid date and site competition in links', () => {
    const selection = selectCalendar({ date: '2026-09-10', comp: 'pl' }, today);
    expect(selection).toEqual({ day: '2026-09-10', competition: 'PL' });
    expect(calendarHref(selection)).toBe('/calendar?date=2026-09-10&comp=pl');
    expect(calendarHref({ ...selection, competition: null })).toBe(
      '/calendar?date=2026-09-10',
    );
  });

  it.each([
    {},
    { date: '2026-02-29', comp: 'elc' },
    { date: ['2026-12-20', today], comp: ['pl', 'cl'] },
  ])('defaults missing, invalid, and repeated parameters: %j', (query) => {
    expect(selectCalendar(query, today)).toEqual({ day: today, competition: null });
  });

  it('lists Monday through Sunday across a year boundary', () => {
    expect(calendarWeek('2027-01-03')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });

  it('aligns the month grid to Monday and handles leap years', () => {
    const february = calendarMonth('2028-02-20');
    expect(february[0]).toBeNull();
    expect(february[1]).toBe('2028-02-01');
    expect(february.at(-1)).toBe('2028-02-29');
    expect(calendarMonth('2026-02-01').at(-1)).toBe('2026-02-28');
  });

  it('moves between month starts across year boundaries and shorter months', () => {
    expect(shiftCalendarMonth('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftCalendarMonth('2027-01-15', -1)).toBe('2026-12-01');
    expect(shiftCalendarMonth('2026-01-31', 1)).toBe('2026-02-01');
  });

  it('groups the padded UTC query by local dates and the selected competition', () => {
    const days = calendarWeek('2026-12-01');
    const fixtures = [
      {
        id: 1,
        utcDate: new Date('2026-12-01T00:30:00Z'),
        competition: { code: 'PL' },
      },
      {
        id: 2,
        utcDate: new Date('2026-12-01T01:00:00Z'),
        competition: { code: 'CL' },
      },
      {
        id: 3,
        utcDate: new Date('2026-12-07T08:30:00Z'),
        competition: { code: 'PL' },
      },
    ];
    const losAngeles = calendarDayFormatter('America/Los_Angeles');
    const tokyo = calendarDayFormatter('Asia/Tokyo');

    expect(
      groupCalendarMatches(fixtures, days, losAngeles, null).get('2026-11-30'),
    ).toEqual(fixtures.slice(0, 2));
    expect(
      groupCalendarMatches(fixtures, days, tokyo, 'PL').get('2026-12-01'),
    ).toEqual([fixtures[0]]);
    expect(
      groupCalendarMatches(fixtures, days, losAngeles, 'PL').get('2026-12-06'),
    ).toEqual([]);
  });
});
