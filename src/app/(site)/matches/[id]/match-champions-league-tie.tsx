import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';

import { ErrorState } from '@/components/common/error-state';
import { LocalTime } from '@/components/common/local-time';
import { MatchStatus } from '@/components/football/match-status';
import { cn } from '@/lib/utils';
import type { matches } from '@/server/db/schema';
import { getChampionsLeagueTie } from '@/server/queries/matches';

type KnockoutFixture = Pick<
  typeof matches.$inferSelect,
  'id' | 'season' | 'stage' | 'homeTeamId' | 'awayTeamId'
>;

const legDateFormat: Intl.DateTimeFormatOptions = { dateStyle: 'medium' };
const legLabels = ['Первый матч', 'Ответный матч'] as const;

export async function MatchChampionsLeagueTie({
  match,
}: {
  match: KnockoutFixture;
}) {
  const { id, season, stage, homeTeamId, awayTeamId } = match;
  if (homeTeamId === null || awayTeamId === null || homeTeamId === awayTeamId)
    return null;

  let tie;
  try {
    tie = await getChampionsLeagueTie(season, stage, id, homeTeamId, awayTeamId);
  } catch (error) {
    unstable_rethrow(error);
    console.error('Champions League tie could not be loaded');
    return (
      <ErrorState
        title="Не удалось загрузить матчи пары"
        text="Попробуйте обновить страницу позже."
      />
    );
  }

  return (
    <section
      aria-labelledby="champions-league-tie-title"
      className="space-y-3 rounded-lg border border-border bg-card p-4 sm:p-6"
    >
      <h2 id="champions-league-tie-title" className="text-h2">
        Двухматчевая пара
      </h2>
      {tie ? (
        <>
          {tie.aggregate && (
            <div className="space-y-1">
              <p className="text-caption text-muted-foreground">
                {tie.aggregate.complete
                  ? 'Общий счёт'
                  : 'Общий счёт по завершённым матчам'}
              </p>
              <p className="text-body font-semibold wrap-anywhere tabular-nums">
                {tie.legs[0].home} {tie.aggregate.firstTeam} :{' '}
                {tie.aggregate.secondTeam} {tie.legs[0].away}
              </p>
            </div>
          )}
          <ol
            className="divide-y divide-border overflow-hidden rounded-md border
              border-border"
          >
            {tie.legs.map((leg, index) => (
              <li key={leg.id}>
                <Link
                  href={`/matches/${leg.id}`}
                  prefetch={false}
                  aria-current={leg.id === id ? 'page' : undefined}
                  className={cn(
                    `block space-y-2 p-3 hover:bg-muted/50 focus-visible:ring-2
                      focus-visible:ring-ring focus-visible:ring-inset`,
                    leg.id === id && 'bg-muted/50',
                  )}
                >
                  <span
                    className="flex flex-wrap items-center justify-between gap-2
                      text-caption text-muted-foreground"
                  >
                    <span className="font-medium">{legLabels[index]}</span>
                    <LocalTime value={leg.kickoff} options={legDateFormat} />
                    <MatchStatus status={leg.status} kickoff={leg.kickoff} />
                  </span>
                  <span
                    className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]
                      items-center gap-2 text-body-sm sm:gap-4"
                  >
                    <span className="text-right wrap-anywhere">{leg.home}</span>
                    <span className="font-semibold whitespace-nowrap tabular-nums">
                      {leg.score ? `${leg.score.home} : ${leg.score.away}` : '—'}
                    </span>
                    <span className="wrap-anywhere">{leg.away}</span>
                  </span>
                  {leg.score?.penalties && (
                    <span
                      className="block text-center text-caption text-muted-foreground
                        tabular-nums"
                    >
                      По пенальти {leg.score.penalties.home} :{' '}
                      {leg.score.penalties.away}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="text-body-sm text-muted-foreground">
          Данные по двум матчам пары пока недоступны.
        </p>
      )}
    </section>
  );
}
