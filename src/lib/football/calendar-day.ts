export const browserTimeZoneCookie = 'football-time-zone';

const dayOptions = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
} as const;

/** Swedish numeric dates use the same year-month-day order as the URL. */
export function calendarDayFormatter(timeZone?: string): Intl.DateTimeFormat {
  if (timeZone && timeZone.length <= 80) {
    try {
      return new Intl.DateTimeFormat('sv-SE', { ...dayOptions, timeZone });
    } catch {
      // A cookie can contain a zone unknown to this server.
    }
  }
  return new Intl.DateTimeFormat('sv-SE', { ...dayOptions, timeZone: 'UTC' });
}

export function isCalendarDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  // Leave enough room to construct neighboring days as four-digit dates.
  if (value < '0002-01-01' || value > '9998-12-31') return false;
  const date = utcMidnight(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

export function utcMidnight(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function shiftCalendarDay(day: string, offset: number): string {
  const date = utcMidnight(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
