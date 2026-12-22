import Link from 'next/link';

import { LocalTime } from '@/components/common/local-time';
import { FavoriteTeamMark } from '@/components/football/favorite-team-mark';
import { ResultBadge } from '@/components/football/result-badge';
import { TeamLogo } from '@/components/football/team-logo';
import type { MatchFormGame } from '@/server/queries/matches';

const dateFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };

export function MatchFormList({ games }: { games: readonly MatchFormGame[] }) {
  if (games.length === 0) {
    return (
      <p className="p-3 text-body-sm text-muted-foreground">
        Нет завершённых матчей
      </p>
    );
  }

  return (
    <ol className="divide-y divide-border">
      {games.map((game) => (
        <li key={game.id}>
          <Link
            href={`/matches/${game.id}`}
            prefetch={false}
            className="flex min-w-0 items-center gap-2 p-3 hover:bg-muted/50
              focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
              has-[[data-favorite-team]]:bg-primary-soft
              has-[[data-favorite-team]]:hover:bg-primary/20"
          >
            <ResultBadge result={game.result} />
            <TeamLogo
              src={game.opponent.crest}
              name={game.opponent.name}
              size={20}
            />
            <span className="flex min-w-0 flex-1 flex-col wrap-anywhere">
              <span
                className="flex min-w-0 items-center gap-1.5 text-body-sm
                  font-medium"
              >
                <span className="min-w-0 wrap-anywhere">{game.opponent.name}</span>
                <FavoriteTeamMark teamId={game.opponent.id} />
              </span>
              <span className="text-caption text-muted-foreground">
                {game.venue === 'home' ? 'Дома' : 'В гостях'} ·{' '}
                <LocalTime value={game.kickoff} options={dateFormat} />
              </span>
            </span>
            <span className="shrink-0 text-body-sm font-semibold tabular-nums">
              {game.goalsFor} : {game.goalsAgainst}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
