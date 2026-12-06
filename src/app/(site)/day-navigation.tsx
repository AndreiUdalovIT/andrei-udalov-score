'use client';

import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import {
  isCalendarDay,
  shiftCalendarDay,
  utcMidnight,
} from '@/lib/football/calendar-day';

const weekdayFormat = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'short',
  timeZone: 'UTC',
});
const dayFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const compactDayFormat = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
});
const daysEachSide = 14;

export function DayNavigation({ day, today }: { day: string; today: string }) {
  const stripRef = useRef<HTMLDivElement>(null);
  const clickedDay = useRef<string | null>(null);
  const [canScrollBack, setCanScrollBack] = useState(false);
  const [canScrollForward, setCanScrollForward] = useState(false);
  const days = Array.from({ length: daysEachSide * 2 + 1 }, (_, index) =>
    shiftCalendarDay(today, index - daysEachSide),
  ).filter(isCalendarDay);

  const updateScrollArrows = useCallback((strip: HTMLDivElement) => {
    const { scrollLeft, scrollWidth, clientWidth } = strip;
    setCanScrollBack(scrollLeft > 1);
    setCanScrollForward(scrollWidth - scrollLeft - clientWidth > 1);
  }, []);

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;

    const observer = new ResizeObserver(() => updateScrollArrows(strip));
    observer.observe(strip);
    return () => observer.disconnect();
  }, [updateScrollArrows]);

  function scrollDates(direction: -1 | 1) {
    const strip = stripRef.current;
    if (strip) strip.scrollLeft += direction * strip.clientWidth;
  }

  useLayoutEffect(() => {
    if (clickedDay.current === day) return;
    clickedDay.current = null;

    const strip = stripRef.current;
    if (!strip) return;

    const selected =
      strip.querySelector('[aria-current="date"]') ??
      (day < today ? strip.firstElementChild : strip.lastElementChild);
    if (!selected) return;

    const { left, width } = selected.getBoundingClientRect();
    const stripLeft = strip.getBoundingClientRect().left;
    strip.scrollLeft += left - stripLeft - (strip.clientWidth - width) / 2;
  }, [day, today]);

  return (
    <nav aria-label="Даты матчей" className="@container flex items-stretch gap-2">
      <div
        className="flex min-w-0 flex-1 items-center rounded-lg bg-muted p-1 lg:gap-1
          @max-[21rem]:px-0.5"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="hidden bg-clip-border hover:bg-foreground/20 lg:inline-flex"
          aria-label="Предыдущие даты"
          disabled={!canScrollBack}
          onClick={() => scrollDates(-1)}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <div
          ref={stripRef}
          role="group"
          aria-label="Лента дат"
          tabIndex={0}
          onScroll={(event) => updateScrollArrows(event.currentTarget)}
          className="grid min-w-0 flex-1 snap-x snap-mandatory scrollbar-thin
            scrollbar-thumb-border auto-cols-[max(2.5rem,20%)] grid-flow-col
            overflow-x-auto overscroll-x-contain rounded-md focus-visible:outline-2
            focus-visible:-outline-offset-2 focus-visible:outline-ring
            lg:no-scrollbar"
        >
          {days.map((date) => {
            const midnight = utcMidnight(date);

            return (
              <Link
                key={date}
                href={`/?date=${date}`}
                aria-current={date === day ? 'date' : undefined}
                prefetch={false}
                scroll={false}
                onNavigate={() => {
                  clickedDay.current = date;
                }}
                className="mx-0.5 flex min-h-11 snap-center flex-col items-center
                  justify-center rounded-md text-caption font-semibold
                  text-muted-foreground hover:text-foreground focus-visible:outline-2
                  focus-visible:-outline-offset-2 focus-visible:outline-ring
                  aria-[current=date]:bg-card aria-[current=date]:text-foreground
                  aria-[current=date]:shadow-sm @max-[21rem]:mx-0.25
                  @max-[21rem]:text-micro"
              >
                {date === today ? 'Сегодня' : weekdayFormat.format(midnight)}
                <time dateTime={date} className="font-normal whitespace-nowrap">
                  <span className="@max-[21rem]:hidden">
                    {dayFormat.format(midnight)}
                  </span>
                  <span className="hidden @max-[21rem]:inline">
                    {compactDayFormat.format(midnight)}
                  </span>
                </time>
              </Link>
            );
          })}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="hidden bg-clip-border hover:bg-foreground/20 lg:inline-flex"
          aria-label="Следующие даты"
          disabled={!canScrollForward}
          onClick={() => scrollDates(1)}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <Link
        href={`/calendar?date=${day}`}
        prefetch={false}
        aria-label="Весь календарь"
        className={buttonVariants({
          variant: 'outline',
          className: 'h-auto px-3 @max-[21rem]:w-11 @max-[21rem]:px-0',
        })}
      >
        <CalendarDays aria-hidden="true" />
        <span className="hidden sm:inline">Календарь</span>
      </Link>
    </nav>
  );
}
