import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { utcMidnight } from '@/lib/football/calendar-day';
import type { MatchTeamIds } from '@/lib/football/favorite-matches';

import { CalendarMonthPicker } from './calendar-month-picker';
import { CalendarMoveButton } from './calendar-move-button';
import { calendarHref, type CalendarSelection } from './calendar-selection';
import { CalendarStickyNavigation } from './calendar-sticky-navigation';
import { CalendarWeekDay } from './calendar-week-day';

const rangeFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const weekdayFormat = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'short',
  timeZone: 'UTC',
});
const labelFormat = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function CalendarWeekNavigation({
  selection,
  today,
  days,
  matchesByDay,
}: {
  selection: CalendarSelection;
  today: string;
  days: readonly string[];
  matchesByDay: ReadonlyMap<string, readonly MatchTeamIds[]>;
}) {
  return (
    <CalendarStickyNavigation selection={selection} today={today}>
      <nav
        aria-label="Неделя матчей"
        className="space-y-3 rounded-lg border border-border bg-card p-3 sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-h2 font-semibold">
            {rangeFormat.formatRange(
              utcMidnight(days[0]!),
              utcMidnight(days.at(-1)!),
            )}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <CalendarMoveButton
              selection={selection}
              offset={-7}
              label="Предыдущая неделя"
            />
            <CalendarMoveButton
              selection={selection}
              offset={7}
              label="Следующая неделя"
            />
            <Button asChild variant="outline" size="lg">
              <Link
                href={calendarHref({ ...selection, day: today })}
                prefetch={false}
                scroll={false}
              >
                Сегодня
              </Link>
            </Button>
            <CalendarMonthPicker selection={selection} today={today} />
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((day) => {
            const date = utcMidnight(day);
            return (
              <CalendarWeekDay
                key={day}
                day={day}
                href={calendarHref({ ...selection, day })}
                active={day === selection.day}
                isToday={day === today}
                label={labelFormat.format(date)}
                weekday={weekdayFormat.format(date)}
                matches={matchesByDay.get(day)}
              />
            );
          })}
        </div>
      </nav>
    </CalendarStickyNavigation>
  );
}
