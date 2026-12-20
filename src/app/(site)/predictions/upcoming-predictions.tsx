import { cookies } from 'next/headers';
import Link from 'next/link';
import { connection } from 'next/server';

import { EmptyState } from '@/components/common/empty-state';
import { MatchRow } from '@/components/football/match-row';
import { PredictionLegend } from '@/components/football/prediction-legend';
import { Button } from '@/components/ui/button';
import { competitionConfig, siteCompetitionCodes } from '@/lib/config/competitions';
import {
  browserTimeZoneCookie,
  calendarDayFormatter,
  shiftCalendarDay,
  utcMidnight,
} from '@/lib/football/calendar-day';
import { plural } from '@/lib/utils/plural';

import { BrowserTimeZone } from '../browser-time-zone';
import {
  sortUpcomingFixtures,
  upcomingHref,
  type UpcomingSelection,
} from './upcoming-selection';

const matchForms = ['матч', 'матча', 'матчей'] as const;

const dateLabel = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

export async function UpcomingPredictions({
  selection,
}: {
  selection: UpcomingSelection;
}) {
  if (!process.env.DATABASE_URL) {
    return <EmptyState title="Данные матчей недоступны" />;
  }

  const cookieStore = await cookies();
  const stored = cookieStore.get(browserTimeZoneCookie)?.value;
  const formatter = calendarDayFormatter(stored);
  await connection();
  const now = new Date();
  const today = formatter.format(now);
  const tomorrow = shiftCalendarDay(today, 1);
  const endDay = shiftCalendarDay(today, 7);

  const { getMatchFeed } = await import('@/server/queries/matches');
  // Share the cached UTC query across time zones, then apply local day boundaries.
  const matches = (
    await getMatchFeed(
      utcMidnight(shiftCalendarDay(today, -1)),
      utcMidnight(shiftCalendarDay(endDay, 1)),
    )
  ).filter(
    (match) =>
      (match.status === 'SCHEDULED' || match.status === 'TIMED') &&
      match.utcDate >= now &&
      formatter.format(match.utcDate) < endDay &&
      (selection.competition === null ||
        match.competition.code === selection.competition),
  );

  const byDay = Map.groupBy(matches, (match) => formatter.format(match.utcDate));
  const predictionCount = matches.filter(({ prediction }) => prediction).length;

  return (
    <div className="min-w-0 space-y-3">
      <BrowserTimeZone stored={stored} />
      {matches.length === 0 ? (
        <EmptyState
          title={
            selection.competition
              ? 'В выбранном турнире нет матчей в ближайшие 7 дней'
              : 'В ближайшие 7 дней матчей нет'
          }
          actions={
            selection.competition && (
              <Button asChild size="lg" variant="outline">
                <Link
                  href={upcomingHref({ ...selection, competition: null })}
                  prefetch={false}
                  scroll={false}
                >
                  Показать все турниры
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <p className="text-body-sm text-muted-foreground">
            {matches.length} {plural(matches.length, matchForms)} · с прогнозом:{' '}
            {predictionCount}
          </p>
          {predictionCount > 0 && <PredictionLegend />}

          {Array.from(byDay, ([day, fixtures]) => (
            <section
              key={day}
              aria-labelledby={`upcoming-day-${day}`}
              className="overflow-hidden rounded-lg border border-border bg-card"
            >
              <h3
                id={`upcoming-day-${day}`}
                className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-b
                  border-border px-3 py-2 text-body-sm font-semibold sm:px-4"
              >
                {day === today ? 'Сегодня' : day === tomorrow ? 'Завтра' : null}
                <time dateTime={day} className="capitalize">
                  {dateLabel.format(utcMidnight(day))}
                </time>
                <span className="text-caption font-normal text-muted-foreground">
                  {fixtures.length} {plural(fixtures.length, matchForms)}
                </span>
              </h3>
              <ul className="divide-y divide-border">
                {sortUpcomingFixtures(fixtures, selection.sort).map((match) => {
                  const code = siteCompetitionCodes.find(
                    (candidate) => candidate === match.competition.code,
                  );
                  const label = code
                    ? competitionConfig[code].label
                    : match.competition.name;

                  return (
                    <li key={match.id}>
                      <MatchRow
                        id={match.id}
                        status={match.status}
                        kickoff={match.utcDate.toISOString()}
                        homeTeam={match.homeTeam}
                        awayTeam={match.awayTeam}
                        homeGoals={match.homeGoals}
                        awayGoals={match.awayGoals}
                        statusNote={
                          <span title={label}>{code === 'CL' ? 'ЛЧ' : label}</span>
                        }
                        prediction={match.prediction}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
