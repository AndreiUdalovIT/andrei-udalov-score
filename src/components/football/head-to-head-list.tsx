import Link from 'next/link';

import { LocalTime } from '@/components/common/local-time';
import { cn } from '@/lib/utils';
import type { getHeadToHead } from '@/server/queries/matches';

import { FavoriteTeamMark } from './favorite-team-mark';
import { TeamLogo } from './team-logo';

const matchDate: Intl.DateTimeFormatOptions = { dateStyle: 'medium' };

export function HeadToHeadList({
  games,
}: {
  games: Awaited<ReturnType<typeof getHeadToHead>>['games'];
}) {
  return (
    <ol
      className="divide-y divide-border overflow-hidden rounded-md border
        border-border"
    >
      {games.map((game) => (
        <li key={game.id}>
          <Link
            href={`/matches/${game.id}`}
            prefetch={false}
            className="block space-y-2 p-3 hover:bg-muted/50 focus-visible:ring-2
              focus-visible:ring-ring focus-visible:ring-inset
              has-[[data-favorite-team]]:bg-primary-soft
              has-[[data-favorite-team]]:hover:bg-primary/20"
          >
            <span
              className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-caption
                text-muted-foreground"
            >
              <LocalTime value={game.kickoff} options={matchDate} />
              <span>{game.competition}</span>
            </span>
            <span
              className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]
                items-center gap-2 text-body-sm sm:gap-4"
            >
              <span className="flex min-w-0 items-center justify-end gap-1.5">
                <FavoriteTeamMark teamId={game.homeTeamId} />
                <span
                  className={cn(
                    'min-w-0 text-right wrap-anywhere',
                    game.homeGoals > game.awayGoals && 'font-semibold',
                  )}
                >
                  {game.home}
                </span>
                <TeamLogo src={game.homeCrest} name={game.home} size={20} />
              </span>
              <span className="font-semibold whitespace-nowrap tabular-nums">
                <span className="sr-only">Счёт </span>
                {game.homeGoals} : {game.awayGoals}
              </span>
              <span className="flex min-w-0 items-center gap-1.5">
                <TeamLogo src={game.awayCrest} name={game.away} size={20} />
                <span
                  className={cn(
                    'min-w-0 wrap-anywhere',
                    game.awayGoals > game.homeGoals && 'font-semibold',
                  )}
                >
                  {game.away}
                </span>
                <FavoriteTeamMark teamId={game.awayTeamId} />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
