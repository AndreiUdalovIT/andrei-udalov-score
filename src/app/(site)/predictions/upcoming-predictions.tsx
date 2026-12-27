import { cookies } from 'next/headers';
import Link from 'next/link';
import { connection } from 'next/server';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { MatchDateGroups } from '@/components/football/match-date-groups';
import { createMatchListEntry } from '@/components/football/match-list-entry';
import { Button } from '@/components/ui/button';
import { competitionConfig, siteCompetitionCodes } from '@/lib/config/competitions';
import {
  browserTimeZoneCookie,
  calendarDayFormatter,
  shiftCalendarDay,
  utcMidnight,
} from '@/lib/football/calendar-day';

import { BrowserTimeZone } from '../browser-time-zone';
import {
  sortUpcomingFixtures,
  upcomingHref,
  type UpcomingSelection,
} from './upcoming-selection';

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
    return <ErrorState title="Данные матчей недоступны" />;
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

  return (
    <div className="min-w-0 space-y-3">
      <BrowserTimeZone stored={stored} />
      <MatchDateGroups
        showCounts
        favoriteEmptyHint="Выберите другой турнир или отключите фильтр."
        groups={Array.from(byDay, ([day, fixtures]) => ({
          day,
          label: dateLabel.format(utcMidnight(day)),
          relativeLabel:
            day === today ? 'Сегодня' : day === tomorrow ? 'Завтра' : undefined,
          matches: sortUpcomingFixtures(fixtures, selection.sort).map((match) => {
            const code = siteCompetitionCodes.find(
              (candidate) => candidate === match.competition.code,
            );
            const label = code
              ? competitionConfig[code].label
              : match.competition.name;
            return createMatchListEntry(
              match,
              <span title={label}>{code === 'CL' ? 'ЛЧ' : label}</span>,
            );
          }),
        }))}
        empty={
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
        }
      />
    </div>
  );
}
