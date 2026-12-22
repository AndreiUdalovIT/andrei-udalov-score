'use client';

import Link from 'next/link';

import { utcMidnight } from '@/lib/football/calendar-day';
import {
  filterFavoriteMatches,
  useFavoriteMatchFilter,
  type MatchTeamIds,
} from '@/lib/football/favorite-matches';
import { useFavoriteTeams } from '@/lib/football/favorite-teams';
import { cn } from '@/lib/utils';
import { plural } from '@/lib/utils/plural';

export function CalendarWeekDay({
  day,
  href,
  active,
  isToday,
  label,
  weekday,
  matches,
}: {
  day: string;
  href: string;
  active: boolean;
  isToday: boolean;
  label: string;
  weekday: string;
  matches?: readonly MatchTeamIds[];
}) {
  const teamIds = useFavoriteTeams((state) => state.teamIds);
  const onlyFavorites = useFavoriteMatchFilter((state) => state.onlyFavorites);
  const count =
    matches && filterFavoriteMatches(matches, teamIds, onlyFavorites).length;

  return (
    <Link
      href={href}
      aria-current={active ? 'date' : undefined}
      aria-label={`${label}${isToday ? ', сегодня' : ''}${
        count === undefined
          ? ''
          : `, ${count} ${plural(count, ['матч', 'матча', 'матчей'])}`
      }`}
      prefetch={false}
      scroll={false}
      className={cn(
        `flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5
        rounded-md text-body-sm font-medium hover:bg-muted focus-visible:outline-2
        focus-visible:-outline-offset-2 focus-visible:outline-ring`,
        active
          ? 'bg-primary text-primary-foreground hover:bg-primary/90'
          : 'text-foreground',
      )}
    >
      <span className={cn('text-caption', !active && 'text-muted-foreground')}>
        {weekday}
      </span>
      <time
        dateTime={day}
        className={cn(
          'tabular-nums',
          isToday && !active && 'font-semibold text-primary',
        )}
      >
        {utcMidnight(day).getUTCDate()}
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
}
