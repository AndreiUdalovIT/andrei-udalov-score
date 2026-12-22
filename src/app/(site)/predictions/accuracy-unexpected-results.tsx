import { ChevronRight } from 'lucide-react';
import Link from 'next/link';

import { LocalTime } from '@/components/common/local-time';
import { FavoriteTeamMark } from '@/components/football/favorite-team-mark';
import { TeamLogo } from '@/components/football/team-logo';
import { competitionConfig } from '@/lib/config/competitions';
import type { MatchAccuracyMetrics } from '@/lib/model/accuracy-metrics';
import { cn } from '@/lib/utils';
import type { UnexpectedMatch } from '@/server/queries/accuracy-metrics';

const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 1,
});
const outcomeLabels = { home: 'П1', draw: 'Х', away: 'П2' } as const;
const initialCount = 5;

function MatchClub({
  team,
  winner,
  home,
}: {
  team: UnexpectedMatch['homeTeam'];
  winner: boolean;
  home?: boolean;
}) {
  const name = team?.name ?? 'Команда';
  return (
    <span
      title={name}
      className={cn(
        'flex min-w-0 items-center gap-2 text-body-sm',
        home && 'md:flex-row-reverse md:justify-start md:text-right',
        winner && 'font-semibold',
      )}
    >
      <TeamLogo src={team?.crest} name={name} size={20} />
      <span className="min-w-0 truncate">{team?.shortName ?? name}</span>
      <FavoriteTeamMark teamId={team?.id} />
    </span>
  );
}

function UnexpectedMatchRow({
  match,
  threshold,
}: {
  match: UnexpectedMatch;
  threshold: number;
}) {
  const { homeGoals, awayGoals, outcome, probability } = match;
  const formattedProbability =
    probability > 0 && probability < 0.001
      ? '<0,1 %'
      : percent.format(probability) === percent.format(threshold)
        ? `<${percent.format(threshold)}`
        : percent.format(probability);

  return (
    <li className="border-t border-border">
      <Link
        href={`/matches/${match.matchId}`}
        prefetch={false}
        className="grid min-w-0 gap-2 px-3 py-3 transition-colors hover:bg-muted
          focus-visible:outline-2 focus-visible:-outline-offset-2
          focus-visible:outline-ring has-[[data-favorite-team]]:bg-primary-soft
          has-[[data-favorite-team]]:hover:bg-primary/20 sm:px-4
          md:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)_minmax(0,1fr)] md:items-center
          md:gap-4"
      >
        <span
          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption
            text-muted-foreground"
        >
          <LocalTime
            value={match.kickoffAt.toISOString()}
            options={{ day: '2-digit', month: '2-digit' }}
          />
          <span>{competitionConfig[match.competitionCode].label}</span>
        </span>
        <span
          className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2
            gap-y-1.5 md:grid-cols-[minmax(0,1fr)_3.25rem_minmax(0,1fr)]"
        >
          <MatchClub team={match.homeTeam} winner={outcome === 'home'} home />
          <span
            aria-hidden="true"
            className="text-right font-semibold tabular-nums md:hidden"
          >
            {homeGoals}
          </span>
          <span
            aria-hidden="true"
            className="hidden text-center font-semibold tabular-nums md:block"
          >
            {homeGoals} : {awayGoals}
          </span>
          <MatchClub team={match.awayTeam} winner={outcome === 'away'} />
          <span
            aria-hidden="true"
            className="text-right font-semibold tabular-nums md:hidden"
          >
            {awayGoals}
          </span>
          <span className="sr-only">
            Счёт за 90 минут {homeGoals}:{awayGoals}
          </span>
        </span>
        <span
          className="flex items-center justify-between gap-2 text-caption
            text-muted-foreground md:justify-end"
        >
          <span>
            Модель давала{' '}
            <strong
              className="text-body-sm font-semibold text-foreground tabular-nums"
            >
              {formattedProbability}
            </strong>{' '}
            на {outcomeLabels[outcome]}
          </span>
          <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
        </span>
      </Link>
    </li>
  );
}

export function AccuracyUnexpectedResults({
  results,
  matches,
  sampleSize,
}: {
  results: MatchAccuracyMetrics['unexpectedResults'];
  matches: readonly UnexpectedMatch[];
  sampleSize: number;
}) {
  const threshold = results.probabilityThreshold;
  const remaining = matches.length - initialCount;
  return (
    <section
      aria-label="Самые неожиданные результаты"
      className="min-w-0 overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className="space-y-1 px-3 py-3 sm:px-4 sm:py-4">
        <h3 className="text-h3 font-semibold">Самые неожиданные результаты</h3>
        <p className="text-body-sm text-muted-foreground">
          Матчи, в которых вероятность случившегося исхода до игры была ниже{' '}
          {percent.format(threshold)}.
        </p>
        <p className="text-body-sm tabular-nums">
          <strong className="font-semibold">
            {results.count} из {sampleSize}
          </strong>{' '}
          · {percent.format(results.rate)} оценённых матчей
        </p>
      </div>
      {matches.length === 0 ? (
        <p
          className="border-t border-border px-3 py-5 text-center text-body-sm
            text-muted-foreground sm:px-4"
        >
          За этот период неожиданных результатов нет
        </p>
      ) : (
        <>
          <ul>
            {matches.slice(0, initialCount).map((match) => (
              <UnexpectedMatchRow
                key={match.matchId}
                match={match}
                threshold={threshold}
              />
            ))}
          </ul>
          {remaining > 0 && (
            <details className="border-t border-border">
              <summary
                className="cursor-pointer px-3 py-3 text-body-sm font-medium
                  hover:bg-muted sm:px-4"
              >
                Ещё {remaining}
              </summary>
              <ul>
                {matches.slice(initialCount).map((match) => (
                  <UnexpectedMatchRow
                    key={match.matchId}
                    match={match}
                    threshold={threshold}
                  />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
