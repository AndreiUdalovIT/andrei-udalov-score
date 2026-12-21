import {
  competitionConfig,
  findSiteCompetitionBySlug,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import {
  isCalendarDay,
  shiftCalendarDay,
  utcMidnight,
} from '@/lib/football/calendar-day';

export type CalendarSelection = {
  day: string;
  competition: SiteCompetitionCode | null;
};

export function selectCalendar(
  query: { date?: string | string[]; comp?: string | string[] },
  today: string,
): CalendarSelection {
  return {
    day: isCalendarDay(query.date) ? query.date : today,
    competition:
      findSiteCompetitionBySlug(
        typeof query.comp === 'string' ? query.comp : undefined,
      ) ?? null,
  };
}

export function calendarHref({ day, competition }: CalendarSelection): string {
  const params = new URLSearchParams({ date: day });
  if (competition) params.set('comp', competitionConfig[competition].slug);
  return `/calendar?${params}`;
}

/** Calendar weeks begin on Monday, regardless of the visitor's time zone. */
export function calendarWeek(day: string): string[] {
  const mondayOffset = (utcMidnight(day).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) =>
    shiftCalendarDay(day, index - mondayOffset),
  ).filter(isCalendarDay);
}

/** Move between month starts without overflowing shorter months. */
export function shiftCalendarMonth(day: string, offset: number): string {
  const date = utcMidnight(day);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 10);
}

/** Leading blanks align the first date with its weekday. */
export function calendarMonth(day: string): (string | null)[] {
  const start = shiftCalendarMonth(day, 0);
  const last = shiftCalendarDay(shiftCalendarMonth(start, 1), -1);
  const leading = (utcMidnight(start).getUTCDay() + 6) % 7;
  return [
    ...Array<null>(leading).fill(null),
    ...Array.from({ length: utcMidnight(last).getUTCDate() }, (_, index) =>
      shiftCalendarDay(start, index),
    ),
  ];
}

export function groupCalendarMatches<
  T extends { utcDate: Date; competition: { code: string } },
>(
  matches: readonly T[],
  days: readonly string[],
  formatter: Intl.DateTimeFormat,
  competition: SiteCompetitionCode | null,
): Map<string, T[]> {
  const groups = new Map<string, T[]>(days.map((day) => [day, []]));
  for (const match of matches) {
    if (competition !== null && match.competition.code !== competition) continue;
    groups.get(formatter.format(match.utcDate))?.push(match);
  }
  return groups;
}
