'use client';

import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { isCalendarDay, utcMidnight } from '@/lib/football/calendar-day';
import { cn } from '@/lib/utils';

import {
  calendarHref,
  calendarMonth,
  shiftCalendarMonth,
  type CalendarSelection,
} from './calendar-selection';

const weekdays = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const monthFormat = new Intl.DateTimeFormat('ru-RU', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const labelFormat = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function CalendarMonthPicker({
  selection,
  today,
}: {
  selection: CalendarSelection;
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => shiftCalendarMonth(selection.day, 0));
  const previous = shiftCalendarMonth(month, -1);
  const next = shiftCalendarMonth(month, 1);

  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        if (value) setMonth(shiftCalendarMonth(selection.day, 0));
        setOpen(value);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Выбрать дату"
          title="Выбрать дату"
        >
          <CalendarDays aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Выбор даты"
        className="w-[min(22rem,calc(100vw-2rem))] gap-3 p-3"
      >
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label="Предыдущий месяц"
            disabled={!isCalendarDay(previous)}
            onClick={() => setMonth(previous)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <p
            aria-live="polite"
            className="text-center text-body font-semibold capitalize"
          >
            {monthFormat.format(utcMidnight(month))}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label="Следующий месяц"
            disabled={!isCalendarDay(next)}
            onClick={() => setMonth(next)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {weekdays.map((weekday) => (
            <span
              key={weekday}
              aria-hidden="true"
              className="text-center text-caption text-muted-foreground"
            >
              {weekday}
            </span>
          ))}
          {calendarMonth(month).map((day, index) => {
            if (day === null)
              return <span key={`blank-${index}`} aria-hidden="true" />;

            const active = day === selection.day;
            const date = utcMidnight(day);
            return (
              <Link
                key={day}
                href={calendarHref({ ...selection, day })}
                prefetch={false}
                scroll={false}
                onNavigate={() => setOpen(false)}
                aria-current={active ? 'date' : undefined}
                aria-label={`${labelFormat.format(date)}${day === today ? ', сегодня' : ''}`}
                className={cn(
                  `grid min-h-10 min-w-0 place-items-center rounded-md text-body-sm
                  font-medium tabular-nums hover:bg-muted focus-visible:outline-2
                  focus-visible:-outline-offset-2 focus-visible:outline-ring`,
                  active
                    ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                    : day === today && 'font-semibold text-primary',
                )}
              >
                <time dateTime={day}>{date.getUTCDate()}</time>
              </Link>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
