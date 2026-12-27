import type { Metadata } from 'next';
import { CalendarDays } from 'lucide-react';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { MatchDayGroups } from '@/components/football/match-day-groups';
import { TournamentNavigation } from '@/components/football/tournament-navigation';
import { ScheduleStaleData } from '@/components/layout/site-sync';
import { Skeleton } from '@/components/ui/skeleton';
import {
  browserTimeZoneCookie,
  calendarDayFormatter,
  shiftCalendarDay,
  utcMidnight,
} from '@/lib/football/calendar-day';

import { BrowserTimeZone } from '../browser-time-zone';
import { MatchFeedBoundary } from '../match-feed-boundary';
import { CalendarEmptyDay } from './calendar-empty-day';
import {
  calendarHref,
  calendarWeek,
  groupCalendarMatches,
  selectCalendar,
  type CalendarSelection,
} from './calendar-selection';
import { CalendarWeekNavigation } from './calendar-week-navigation';

export const metadata: Metadata = { title: 'Календарь' };

const dayFormat = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

async function CalendarWeekMatches({
  selection,
  today,
  formatter,
}: {
  selection: CalendarSelection;
  today: string;
  formatter: Intl.DateTimeFormat;
}) {
  const days = calendarWeek(selection.day);
  if (!process.env.DATABASE_URL) {
    return (
      <>
        <CalendarWeekNavigation
          selection={selection}
          today={today}
          days={days}
          matchesByDay={new Map()}
        />
        <EmptyState icon={CalendarDays} title="Данные матчей недоступны" />
      </>
    );
  }

  const { getMatchFeed } = await import('@/server/queries/matches');
  // A local week can include parts of the neighboring UTC days.
  const until = utcMidnight(shiftCalendarDay(days.at(-1)!, 2));
  const matches = await getMatchFeed(
    utcMidnight(shiftCalendarDay(days[0]!, -1)),
    until,
  );
  const groups = groupCalendarMatches(
    matches,
    days,
    formatter,
    selection.competition,
  );
  const matchesByDay = new Map(
    Array.from(groups, ([day, fixtures]) => [
      day,
      fixtures.map(({ homeTeamId, awayTeamId }) => ({ homeTeamId, awayTeamId })),
    ]),
  );
  const selectedMatches = groups.get(selection.day) ?? [];

  return (
    <>
      <CalendarWeekNavigation
        selection={selection}
        today={today}
        days={days}
        matchesByDay={matchesByDay}
      />
      <section aria-labelledby="calendar-day-heading" className="space-y-3">
        <h2 id="calendar-day-heading" className="text-h2 font-semibold capitalize">
          {dayFormat.format(utcMidnight(selection.day))}
        </h2>
        <MatchDayGroups
          matches={selectedMatches}
          showSummary
          empty={
            selectedMatches.length === 0 && (
              <CalendarEmptyDay
                selection={selection}
                formatter={formatter}
                matches={matches}
                until={until}
              />
            )
          }
        />
      </section>
    </>
  );
}

function CalendarSkeleton() {
  return (
    <div role="status" aria-label="Загрузка календаря" className="space-y-3">
      <Skeleton className="h-36 rounded-lg" />
      <Skeleton className="h-42 rounded-lg" />
    </div>
  );
}

async function CalendarContent({
  searchParams,
}: Pick<PageProps<'/calendar'>, 'searchParams'>) {
  const [query, cookieStore] = await Promise.all([searchParams, cookies()]);
  const stored = cookieStore.get(browserTimeZoneCookie)?.value;
  const formatter = calendarDayFormatter(stored);
  await connection();
  const today = formatter.format(new Date());
  const selection = selectCalendar(query, today);

  return (
    <>
      <BrowserTimeZone stored={stored} />
      <TournamentNavigation
        label="Турнир календаря"
        competition={selection.competition}
        includeAll
        hrefFor={(competition) => calendarHref({ ...selection, competition })}
      />
      <Suspense>
        <ScheduleStaleData day={selection.day} competition={selection.competition} />
      </Suspense>
      <MatchFeedBoundary
        key={`${selection.day}:${selection.competition ?? 'all'}`}
        title="Не удалось загрузить матчи"
      >
        <Suspense fallback={<CalendarSkeleton />}>
          <CalendarWeekMatches
            selection={selection}
            today={today}
            formatter={formatter}
          />
        </Suspense>
      </MatchFeedBoundary>
    </>
  );
}

export default function CalendarPage({ searchParams }: PageProps<'/calendar'>) {
  return (
    <div className="flex min-w-0 flex-col gap-4 py-6 sm:py-8">
      <h1 className="text-h1">Календарь</h1>
      <Suspense fallback={<CalendarSkeleton />}>
        <CalendarContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
