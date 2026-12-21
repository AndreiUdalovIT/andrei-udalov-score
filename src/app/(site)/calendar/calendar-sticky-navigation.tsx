'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { competitionConfig } from '@/lib/config/competitions';
import { utcMidnight } from '@/lib/football/calendar-day';
import { cn } from '@/lib/utils';

import { CalendarMoveButton } from './calendar-move-button';
import type { CalendarSelection } from './calendar-selection';

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function CalendarStickyNavigation({
  children,
  selection,
  today,
}: {
  children: ReactNode;
  selection: CalendarSelection;
  today: string;
}) {
  const controlsRef = useRef<HTMLDivElement>(null);
  const [scrolledAway, setScrolledAway] = useState(false);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setScrolledAway(
          !entry.isIntersecting &&
            entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 56),
        );
      },
      { rootMargin: '-56px 0px 0px 0px' },
    );
    observer.observe(controls);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div ref={controlsRef}>{children}</div>
      <nav
        aria-label="Быстрый выбор даты"
        aria-hidden={!scrolledAway}
        className={cn(
          `sticky top-14 z-10 -mx-4 -mt-4 -mb-12 grid h-12 shrink-0
          grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b
          bg-background px-2 lg:hidden`,
          !scrolledAway && 'invisible',
        )}
      >
        <CalendarMoveButton
          selection={selection}
          offset={-1}
          label="Предыдущий день"
          variant="ghost"
        />
        <div className="min-w-0 text-center">
          <time
            dateTime={selection.day}
            className="block truncate text-body-sm font-semibold tabular-nums"
          >
            {selection.day === today ? 'Сегодня, ' : ''}
            {dateFormat.format(utcMidnight(selection.day))}
          </time>
          {selection.competition && (
            <span className="block truncate text-caption text-muted-foreground">
              {competitionConfig[selection.competition].label}
            </span>
          )}
        </div>
        <CalendarMoveButton
          selection={selection}
          offset={1}
          label="Следующий день"
          variant="ghost"
        />
      </nav>
    </>
  );
}
