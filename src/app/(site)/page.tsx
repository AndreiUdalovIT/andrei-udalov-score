import { CalendarDays, ChevronRight, Scale } from 'lucide-react';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { MatchDayGroups } from '@/components/football/match-day-groups';
import { FavoriteTeamsSection } from '@/components/football/favorite-teams-section';
import { ScheduleStaleData } from '@/components/layout/site-sync';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { competitionConfig, siteCompetitionCodes } from '@/lib/config/competitions';
import {
  browserTimeZoneCookie,
  calendarDayFormatter,
  isCalendarDay,
  shiftCalendarDay,
  utcMidnight,
} from '@/lib/football/calendar-day';

import { BrowserTimeZone } from './browser-time-zone';
import { DayNavigation } from './day-navigation';
import { HomeAccuracy } from './home-accuracy';
import { MatchFeedBoundary } from './match-feed-boundary';

async function DayMatches({
  day,
  today,
  formatter,
}: {
  day: string;
  today: string;
  formatter: Intl.DateTimeFormat;
}) {
  if (!process.env.DATABASE_URL) {
    return <ErrorState title="Данные матчей недоступны" />;
  }

  const { getMatchFeed } = await import('@/server/queries/matches');
  // A local date can touch either neighboring UTC day. Keep the query shared
  // across time zones, then match the local calendar date using browser rules.
  const matches = (
    await getMatchFeed(
      utcMidnight(shiftCalendarDay(day, -1)),
      utcMidnight(shiftCalendarDay(day, 2)),
    )
  ).filter((match) => formatter.format(match.utcDate) === day);

  if (matches.length === 0) {
    return (
      <MatchDayGroups
        matches={matches}
        empty={
          <EmptyState
            icon={CalendarDays}
            title="В этот день матчей нет"
            actions={
              day !== today && (
                <Button asChild variant="outline" size="lg">
                  <Link href="/" scroll={false}>
                    К сегодняшним матчам
                  </Link>
                </Button>
              )
            }
          />
        }
      />
    );
  }

  return <MatchDayGroups matches={matches} />;
}

async function HomeFeed({ searchParams }: Pick<PageProps<'/'>, 'searchParams'>) {
  const [{ date }, cookieStore] = await Promise.all([searchParams, cookies()]);
  const stored = cookieStore.get(browserTimeZoneCookie)?.value;
  const formatter = calendarDayFormatter(stored);
  await connection();
  const today = formatter.format(new Date());
  const day = isCalendarDay(date) ? date : today;

  return (
    <div className="space-y-3">
      <BrowserTimeZone stored={stored} />
      <DayNavigation day={day} today={today} />
      <Suspense>
        <ScheduleStaleData day={day} />
      </Suspense>
      <MatchFeedBoundary key={day} title="Не удалось загрузить матчи">
        <Suspense fallback={<MatchFeedSkeleton />}>
          <DayMatches day={day} today={today} formatter={formatter} />
        </Suspense>
      </MatchFeedBoundary>
    </div>
  );
}

function MatchFeedSkeleton() {
  return (
    <div role="status" aria-label="Загрузка матчей">
      <Skeleton className="h-42 w-full rounded-lg" />
    </div>
  );
}

function HomeLeagues({ sidebar = false }: { sidebar?: boolean }) {
  return (
    <nav
      aria-label="Лиги"
      className={
        sidebar
          ? 'hidden rounded-lg border border-border bg-card xl:block'
          : 'min-w-0 space-y-3 xl:hidden'
      }
    >
      <h2
        className={
          sidebar
            ? 'border-b border-border px-4 py-3 text-base font-semibold'
            : 'text-h2 font-semibold'
        }
      >
        Лиги
      </h2>
      <ul
        className={
          sidebar
            ? 'divide-y divide-border'
            : 'flex gap-2 overflow-x-auto px-0.5 py-0.5'
        }
      >
        {siteCompetitionCodes.map((code) => {
          const { label, slug } = competitionConfig[code];
          return (
            <li key={code} className={sidebar ? undefined : 'shrink-0'}>
              <Link
                href={`/leagues/${slug}`}
                prefetch={false}
                className={
                  sidebar
                    ? `flex min-h-11 items-center justify-between gap-2 px-4
                      text-body-sm font-medium hover:bg-muted focus-visible:outline-2
                      focus-visible:-outline-offset-2 focus-visible:outline-ring`
                    : `flex min-h-11 items-center rounded-md border border-border
                      bg-card px-3 text-body-sm font-medium whitespace-nowrap
                      hover:bg-muted focus-visible:outline-2
                      focus-visible:-outline-offset-2 focus-visible:outline-ring`
                }
              >
                {label}
                {sidebar && (
                  <ChevronRight
                    aria-hidden="true"
                    className="size-3.5 text-muted-foreground"
                  />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default function HomePage({ searchParams }: PageProps<'/'>) {
  return (
    <div className="space-y-5 py-6 sm:space-y-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-h1">Udalov Score</h1>
        <Button asChild variant="outline" size="lg" className="lg:hidden">
          <Link href="/compare" prefetch={false}>
            <Scale aria-hidden="true" />
            Сравнение
          </Link>
        </Button>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          <FavoriteTeamsSection />
          <HomeLeagues />
          <section aria-labelledby="home-matches" className="space-y-3">
            <h2 id="home-matches" className="text-h2 font-semibold">
              Матчи
            </h2>
            <Suspense fallback={<MatchFeedSkeleton />}>
              <HomeFeed searchParams={searchParams} />
            </Suspense>
          </section>
        </div>
        <aside className="min-w-0 space-y-4 xl:sticky xl:top-20">
          <HomeAccuracy />
          <HomeLeagues sidebar />
        </aside>
      </div>
    </div>
  );
}
