import { CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { LocalTime } from '@/components/common/local-time';
import { Button } from '@/components/ui/button';
import { isCalendarDay } from '@/lib/football/calendar-day';
import type { getMatchFeed } from '@/server/queries/matches';

import { calendarHref, type CalendarSelection } from './calendar-selection';

export async function CalendarEmptyDay({
  selection,
  formatter,
  matches,
  until,
}: {
  selection: CalendarSelection;
  formatter: Intl.DateTimeFormat;
  matches: Awaited<ReturnType<typeof getMatchFeed>>;
  until: Date;
}) {
  const { competition, day } = selection;
  let nextMatch =
    matches.find(
      (match) =>
        formatter.format(match.utcDate) > day &&
        (competition === null || match.competition.code === competition) &&
        match.status !== 'CANCELLED' &&
        match.status !== 'POSTPONED',
    ) ?? null;
  let lookupFailed = false;
  if (!nextMatch) {
    try {
      const { getNextCalendarMatch } = await import('@/server/queries/matches');
      nextMatch = await getNextCalendarMatch(until, competition);
    } catch (error) {
      unstable_rethrow(error);
      console.error('calendar next match could not be loaded');
      lookupFailed = true;
    }
  }

  const match = nextMatch;
  const nextDay = match && formatter.format(match.utcDate);
  const showAll =
    competition !== null &&
    matches.some((match) => formatter.format(match.utcDate) === day);
  const canNavigate = match !== null && isCalendarDay(nextDay);

  return (
    <EmptyState
      icon={CalendarDays}
      title="В этот день матчей нет"
      text={
        canNavigate ? (
          <>
            Следующий матч — {match.homeTeam?.shortName ?? '—'} —{' '}
            {match.awayTeam?.shortName ?? '—'},{' '}
            <LocalTime
              value={match.utcDate.toISOString()}
              options={{
                day: 'numeric',
                month: 'long',
                hour: '2-digit',
                minute: '2-digit',
              }}
            />
            .
          </>
        ) : lookupFailed ? (
          'Ближайший матч временно недоступен.'
        ) : (
          'В загруженном расписании нет матчей после этой даты.'
        )
      }
      actions={
        (showAll || canNavigate) && (
          <>
            {showAll && (
              <Button asChild size="lg" variant="outline">
                <Link
                  href={calendarHref({ ...selection, competition: null })}
                  prefetch={false}
                  scroll={false}
                >
                  Показать все турниры
                </Link>
              </Button>
            )}
            {canNavigate && (
              <Button asChild size="lg" variant="outline">
                <Link
                  href={calendarHref({ ...selection, day: nextDay })}
                  prefetch={false}
                  scroll={false}
                >
                  К следующей дате с матчами
                </Link>
              </Button>
            )}
          </>
        )
      }
    />
  );
}
