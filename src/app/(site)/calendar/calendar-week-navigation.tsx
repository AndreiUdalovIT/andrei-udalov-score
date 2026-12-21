import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { utcMidnight } from '@/lib/football/calendar-day';
import { cn } from '@/lib/utils';
import { plural } from '@/lib/utils/plural';

import { CalendarMonthPicker } from './calendar-month-picker';
import { CalendarMoveButton } from './calendar-move-button';
import { calendarHref, type CalendarSelection } from './calendar-selection';
import { CalendarStickyNavigation } from './calendar-sticky-navigation';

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
  matchCounts,
}: {
  selection: CalendarSelection;
  today: string;
  days: readonly string[];
  matchCounts: ReadonlyMap<string, number>;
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
            const count = matchCounts.get(day);
            const active = day === selection.day;
            const label = labelFormat.format(date);
            return (
              <Link
                key={day}
                href={calendarHref({ ...selection, day })}
                aria-current={active ? 'date' : undefined}
                aria-label={`${label}${day === today ? ', сегодня' : ''}${
                  count === undefined
                    ? ''
                    : `, ${count} ${plural(count, ['матч', 'матча', 'матчей'])}`
                }`}
                prefetch={false}
                scroll={false}
                className={cn(
                  `flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5
                  rounded-md text-body-sm font-medium hover:bg-muted
                  focus-visible:outline-2 focus-visible:-outline-offset-2
                  focus-visible:outline-ring`,
                  active
                    ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                    : 'text-foreground',
                )}
              >
                <span
                  className={cn('text-caption', !active && 'text-muted-foreground')}
                >
                  {weekdayFormat.format(date)}
                </span>
                <time
                  dateTime={day}
                  className={cn(
                    'tabular-nums',
                    day === today && !active && 'font-semibold text-primary',
                  )}
                >
                  {date.getUTCDate()}
                </time>
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-1.5 rounded-full',
                    count
                      ? active
                        ? 'bg-primary-foreground'
                        : 'bg-primary'
                      : 'bg-transparent',
                  )}
                />
              </Link>
            );
          })}
        </div>
      </nav>
    </CalendarStickyNavigation>
  );
}
