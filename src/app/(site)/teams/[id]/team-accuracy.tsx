import { Check, X } from 'lucide-react';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LocalTime } from '@/components/common/local-time';
import { Button } from '@/components/ui/button';
import type { SiteCompetitionCode } from '@/lib/config/competitions';
import { getTeamSeasonAccuracy } from '@/server/queries/accuracy-metrics';

const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 0,
});
const score = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

export async function TeamAccuracy({
  teamId,
  code,
  season,
}: {
  teamId: number;
  code: SiteCompetitionCode;
  season: number;
}) {
  let summary;
  try {
    summary = await getTeamSeasonAccuracy(teamId, code, season);
  } catch (error) {
    unstable_rethrow(error);
    console.error('team prediction accuracy could not be loaded');
    return <ErrorState title="Не удалось загрузить точность прогнозов команды" />;
  }

  const {
    sampleSize,
    correctCount,
    accuracy,
    brierScore,
    tournamentBrierScore,
    outcomes,
  } = summary;
  if (accuracy === null || brierScore === null) {
    return (
      <EmptyState title="Пока нет завершённых матчей команды с опубликованным прогнозом" />
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 tabular-nums">
          <span className="text-[2rem] leading-none font-semibold">
            {correctCount}
          </span>
          <span className="text-body text-muted-foreground">из {sampleSize}</span>
          <span className="ml-auto text-body font-semibold">
            {percent.format(accuracy)}
          </span>
        </div>
        <p className="mt-1 text-caption text-muted-foreground">Угадано исходов</p>
      </div>
      <ol
        aria-label="Точность по матчам в порядке дат"
        className="flex flex-wrap gap-1"
      >
        {outcomes.map(({ matchId, kickoffAt, correct }) => {
          const label = correct ? 'Исход угадан' : 'Исход не угадан';
          const Icon = correct ? Check : X;
          return (
            <li key={matchId}>
              <Button
                asChild
                size="icon"
                variant="outline"
                className={
                  correct
                    ? 'border-win/25 bg-win/10 text-win hover:bg-win/20'
                    : 'border-loss/25 bg-loss/10 text-loss hover:bg-loss/20'
                }
              >
                <Link href={`/matches/${matchId}`} prefetch={false} title={label}>
                  <Icon aria-hidden="true" />
                  <span className="sr-only">
                    {label} ·{' '}
                    <LocalTime
                      value={kickoffAt.toISOString()}
                      options={{ day: 'numeric', month: 'long' }}
                    />
                  </span>
                </Link>
              </Button>
            </li>
          );
        })}
      </ol>
      <div className="space-y-1 border-t border-border pt-3">
        <dl className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-body-sm">
          <dt className="text-muted-foreground">Brier score</dt>
          <dd className="font-semibold tabular-nums">{score.format(brierScore)}</dd>
        </dl>
        {tournamentBrierScore !== null && (
          <p className="text-caption text-muted-foreground">
            По турниру — {score.format(tournamentBrierScore)}
          </p>
        )}
        <p className="text-caption text-muted-foreground">
          Оценка вероятностей П1, Х и П2. Меньше — лучше.
        </p>
      </div>
    </div>
  );
}
