import { CalendarDays, Check, ChevronRight, X } from 'lucide-react';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { MatchRow } from '@/components/football/match-row';
import { MyTeams } from '@/components/football/my-team-card';
import { TeamLogo } from '@/components/football/team-logo';
import { Button, buttonVariants } from '@/components/ui/button';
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
import { HomeAccuracy } from './home-accuracy';
import { MatchFeedBoundary } from './match-feed-boundary';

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
const dayOffsets = [-2, -1, 0, 1, 2];

function DayNavigation({ day, today }: { day: string; today: string }) {
  const days = dayOffsets
    .map((offset) => shiftCalendarDay(day, offset))
    .filter(isCalendarDay);

  return (
    <nav aria-label="Даты матчей" className="@container flex items-stretch gap-2">
      <div
        className="grid min-w-0 flex-1 grid-cols-5 gap-1 rounded-lg bg-muted p-1
          @max-[21rem]:gap-0.5 @max-[21rem]:px-0.5"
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
              className="flex min-h-11 flex-col items-center justify-center
                rounded-md text-caption font-semibold text-muted-foreground
                hover:text-foreground focus-visible:outline-2
                focus-visible:outline-ring aria-[current=date]:bg-card
                aria-[current=date]:text-foreground aria-[current=date]:shadow-sm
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

function PredictionLegend() {
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption
        text-muted-foreground"
    >
      <span>Прогноз модели, %</span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-xs bg-chart-home" />
        П1 — победа хозяев
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-xs bg-chart-draw" />Х —
        ничья
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-xs bg-chart-away" />
        П2 — победа гостей
      </span>
      <span className="flex items-center gap-1.5">
        <Check aria-hidden="true" className="size-3 text-win" strokeWidth={2.5} />
        <X aria-hidden="true" className="size-3 text-loss" strokeWidth={2.5} />
        Итог прогноза
      </span>
    </div>
  );
}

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
    return <EmptyState icon={CalendarDays} title="Данные матчей недоступны" />;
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
    );
  }

  return (
    <div className="space-y-3">
      {matches.some((match) => match.prediction) && <PredictionLegend />}
      {siteCompetitionCodes.map((code) => {
        const group = matches.filter((match) => match.competition.code === code);
        const competition = group[0]?.competition;
        if (!competition) return null;
        const { slug, label } = competitionConfig[code];

        return (
          <section
            key={code}
            aria-label={label}
            className="rounded-lg border border-border bg-card"
          >
            <h3 className="border-b border-border">
              <Link
                href={`/leagues/${slug}`}
                className="flex min-h-11 items-center gap-2 rounded-t-lg px-3
                  text-body-sm font-semibold hover:bg-muted focus-visible:outline-2
                  focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-4"
              >
                <TeamLogo src={competition.emblem} name={label} size={20} />
                {label}
              </Link>
            </h3>
            <ul className="divide-y divide-border">
              {group.map((match) => (
                <li key={match.id}>
                  <MatchRow
                    id={match.id}
                    status={match.status}
                    kickoff={match.utcDate.toISOString()}
                    homeTeam={match.homeTeam}
                    awayTeam={match.awayTeam}
                    homeGoals={match.homeGoals}
                    awayGoals={match.awayGoals}
                    prediction={match.prediction}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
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
      <h1 className="text-h1">Udalov Score</h1>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          <MyTeams />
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
