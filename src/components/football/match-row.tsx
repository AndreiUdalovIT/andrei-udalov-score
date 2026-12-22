import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { MatchStatus as Status, Outcome } from '@/lib/types/football';
import { cn } from '@/lib/utils';

import { FavoriteTeamMark } from './favorite-team-mark';
import { MatchStatus, statusKind } from './match-status';
import { PredictionBar } from './prediction-bar';
import { TeamLogo } from './team-logo';

type MatchRowTeam = Readonly<{
  id?: number;
  name: string;
  shortName?: string;
  crest?: string | null;
  favorite?: boolean;
}>;

export type MatchRowProps = {
  id: number;
  status: Status;
  /** Kickoff as an ISO timestamp. MatchStatus displays it in local time. */
  kickoff: string;
  homeTeam: MatchRowTeam | null;
  awayTeam: MatchRowTeam | null;
  homeGoals: number | null;
  awayGoals: number | null;
  statusNote?: ReactNode;
  prediction?: Readonly<{
    percentages: Readonly<Record<Outcome, number>>;
    favorite: Outcome;
    /** Verified outcome at 90 minutes from the server-side assessment. */
    outcome?: Outcome | null;
  }> | null;
  className?: string;
};

export function MatchRow({
  id,
  status,
  kickoff,
  homeTeam,
  awayTeam,
  homeGoals,
  awayGoals,
  statusNote,
  prediction,
  className,
}: MatchRowProps) {
  const kind = statusKind(status);
  const score =
    (kind === 'live' || kind === 'suspended' || kind === 'finished') &&
    homeGoals !== null &&
    awayGoals !== null
      ? { home: homeGoals, away: awayGoals }
      : null;

  const predictionProps = prediction && {
    ...prediction.percentages,
    favorite: prediction.favorite,
    outcome: status === 'FINISHED' ? (prediction.outcome ?? undefined) : undefined,
    dimmed: kind !== 'upcoming',
  };

  return (
    <div className="@container min-w-0">
      <Link
        href={`/matches/${id}`}
        prefetch={false}
        className={cn(
          `grid min-w-0 grid-cols-[3rem_minmax(0,1fr)_4.5rem]
          grid-rows-[repeat(2,auto)] items-center gap-x-2 gap-y-1.5 px-2.5 py-2.5
          text-foreground transition-colors hover:bg-muted focus-visible:outline-2
          focus-visible:-outline-offset-2 focus-visible:outline-ring
          has-[[data-favorite-team]]:bg-primary-soft
          has-[[data-favorite-team]]:hover:bg-primary/20
          @xs:grid-cols-[3.5rem_minmax(0,1fr)_5.25rem] @xs:gap-x-2.5 @xs:px-3
          @2xl:min-h-15
          @2xl:grid-cols-[6rem_minmax(0,1fr)_3.5rem_minmax(0,1fr)_10.5rem_0.875rem]
          @2xl:grid-rows-1 @2xl:gap-3 @2xl:px-4 @2xl:py-0`,
          kind === 'cancelled' && 'text-muted-foreground',
          className,
        )}
      >
        <div className="col-start-1 row-span-2 row-start-1 min-w-0 @2xl:row-span-1">
          <div className="@2xl:hidden">
            <MatchStatus
              status={status}
              kickoff={kickoff}
              note={statusNote}
              compact
            />
          </div>
          <div className="hidden @2xl:block">
            <MatchStatus status={status} kickoff={kickoff} note={statusNote} />
          </div>
        </div>

        <MatchTeam
          team={homeTeam}
          side="home"
          goals={score?.home ?? null}
          winner={kind === 'finished' && score !== null && score.home > score.away}
        />

        <span
          aria-hidden="true"
          className={cn(
            `hidden text-center text-score whitespace-nowrap tabular-nums
            @2xl:col-start-3 @2xl:row-start-1 @2xl:block`,
            score === null && 'text-subtle-foreground',
          )}
        >
          {score === null ? '—' : `${score.home} : ${score.away}`}
        </span>

        <MatchTeam
          team={awayTeam}
          side="away"
          goals={score?.away ?? null}
          winner={kind === 'finished' && score !== null && score.away > score.home}
        />
        {score && (
          <span className="sr-only">
            Счёт {score.home}:{score.away}
          </span>
        )}

        <div
          className="col-start-3 row-span-2 row-start-1 min-w-0 @2xl:col-start-5
            @2xl:row-span-1"
        >
          {predictionProps ? (
            <>
              <div className="@2xl:hidden">
                <PredictionBar {...predictionProps} size="sm" />
              </div>
              <div className="hidden @2xl:block">
                <PredictionBar {...predictionProps} />
              </div>
            </>
          ) : (
            <span
              className="block text-right text-caption text-muted-foreground
                @2xl:text-left"
            >
              <span className="sr-only @2xl:not-sr-only">Без прогноза</span>
              <span aria-hidden="true" className="@2xl:hidden">
                —
              </span>
            </span>
          )}
        </div>

        <ChevronRight
          aria-hidden="true"
          className="col-start-6 row-start-1 hidden size-3.5 text-subtle-foreground
            @2xl:block"
        />
      </Link>
    </div>
  );
}

function MatchTeam({
  team,
  side,
  goals,
  winner,
}: {
  team: MatchRowTeam | null;
  side: 'home' | 'away';
  goals: number | null;
  winner: boolean;
}) {
  const name = team?.name ?? 'Команда не определена';
  const home = side === 'home';

  return (
    <div
      className={cn(
        `col-start-2 flex min-w-0 items-center gap-2 text-body-sm @2xl:row-start-1
        @2xl:gap-2.5 @2xl:text-body`,
        home
          ? 'row-start-1 @2xl:justify-end @2xl:text-right'
          : 'row-start-2 @2xl:col-start-4',
      )}
      title={name}
    >
      <TeamLogo
        src={team?.crest}
        name={name}
        size={24}
        className={cn('size-5! @2xl:size-6!', home && '@2xl:order-last')}
      />
      <span className={cn('min-w-0 truncate', winner && 'font-semibold')}>
        {team?.shortName ?? name}
      </span>
      <FavoriteTeamMark
        teamId={team?.id}
        favorite={team?.favorite}
        className={cn(home && '@2xl:order-first')}
      />
      <span
        aria-hidden="true"
        className={cn(
          'mr-1 ml-auto shrink-0 font-semibold tabular-nums @2xl:hidden',
          goals === null && 'text-subtle-foreground',
        )}
      >
        {goals ?? '—'}
      </span>
    </div>
  );
}
