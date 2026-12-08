import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { statusKind } from '@/components/football/match-status';
import { PredictionBar } from '@/components/football/prediction-bar';
import { roundOutcomePercentages } from '@/lib/model/outcome-percentages';
import type { matches } from '@/server/db/schema';
import { getMatchPredictionAssessment } from '@/server/queries/predictions';

import { ScoreHeatmap } from './score-heatmap';

type MatchForecastFixture = Pick<
  typeof matches.$inferSelect,
  'id' | 'homeTeamId' | 'awayTeamId' | 'status' | 'utcDate'
>;

const goalFormat = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const percentFormat = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 0,
});

export async function MatchForecast({ match }: { match: MatchForecastFixture }) {
  const kind = statusKind(match.status);
  if (
    kind === 'postponed' ||
    kind === 'cancelled' ||
    match.homeTeamId === null ||
    match.awayTeamId === null
  ) {
    return <EmptyState title="Прогноз для этого матча недоступен" />;
  }

  let saved;
  try {
    saved = await getMatchPredictionAssessment(match.id);
  } catch (error) {
    unstable_rethrow(error);
    console.error('match prediction could not be loaded');
    return (
      <ErrorState
        title="Не удалось загрузить прогноз"
        text="Попробуйте обновить страницу позже."
      />
    );
  }

  const prediction = saved?.prediction;
  if (
    !prediction ||
    prediction.homeTeamId !== match.homeTeamId ||
    prediction.awayTeamId !== match.awayTeamId ||
    prediction.kickoffAt.getTime() !== match.utcDate.getTime()
  ) {
    return <EmptyState title="Прогноз для этого матча недоступен" />;
  }

  const { expectedGoals, probabilities } = prediction;
  const outcome =
    match.status === 'FINISHED' ? saved?.assessment?.outcome : undefined;

  return (
    <section
      aria-labelledby="match-forecast-title"
      className="space-y-4 rounded-lg border border-border bg-card p-4 sm:p-6"
    >
      <h2 id="match-forecast-title" className="text-h2">
        Предматчевый прогноз
      </h2>
      <div className="space-y-2">
        <div
          aria-hidden="true"
          className="flex justify-between gap-2 text-caption text-muted-foreground"
        >
          <span>П1 · Хозяева</span>
          <span>Х · Ничья</span>
          <span>П2 · Гости</span>
        </div>
        <PredictionBar
          {...roundOutcomePercentages(probabilities.outcomes)}
          favorite={probabilities.favorite}
          outcome={outcome}
          dimmed={kind !== 'upcoming'}
        />
      </div>
      <dl className="grid gap-3 border-t border-border pt-3 sm:grid-cols-3">
        <div>
          <dt className="text-caption text-muted-foreground">Ожидаемые голы (λ)</dt>
          <dd className="text-body font-semibold tabular-nums">
            {goalFormat.format(expectedGoals.home)} :{' '}
            {goalFormat.format(expectedGoals.away)}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-muted-foreground">Больше 2,5 гола</dt>
          <dd className="text-body font-semibold tabular-nums">
            {percentFormat.format(probabilities.over25)}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-muted-foreground">Обе забьют</dt>
          <dd className="text-body font-semibold tabular-nums">
            {percentFormat.format(probabilities.bothTeamsToScore)}
          </dd>
        </div>
      </dl>
      <ScoreHeatmap probabilities={probabilities.probabilities} />
      {expectedGoals.lowData && (
        <p className="text-caption text-muted-foreground">Мало данных по командам</p>
      )}
    </section>
  );
}
