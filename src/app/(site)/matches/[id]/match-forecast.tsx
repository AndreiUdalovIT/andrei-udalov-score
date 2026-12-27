import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LocalTime } from '@/components/common/local-time';
import { statusKind } from '@/components/football/match-status';
import { MethodologyLink } from '@/components/football/methodology-link';
import { PredictionBar } from '@/components/football/prediction-bar';
import {
  championsLeagueClubModelVersion,
  championsLeagueDomesticModelVersion,
  domesticLeagueClubModelVersion,
  predictionModelConfig,
} from '@/lib/config/model-predictions';
import { roundOutcomePercentages } from '@/lib/model/outcome-percentages';
import type { Outcome } from '@/lib/types/football';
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

const cutoffFormat: Intl.DateTimeFormatOptions = {
  dateStyle: 'medium',
  timeStyle: 'short',
};

const modelInputs: Readonly<Record<string, string>> = {
  [predictionModelConfig.version]:
    'Модель учитывает среднюю результативность турнира и оценивает атаку и защиту команд отдельно для домашних и выездных матчей.',
  [domesticLeagueClubModelVersion]:
    'Модель оценивает атаку и защиту с учётом силы соперников по матчам текущего и предыдущего сезонов.',
  [championsLeagueDomesticModelVersion]:
    'Модель уточняет ожидаемые голы в Лиге чемпионов по результатам команд в доступных национальных лигах.',
  [championsLeagueClubModelVersion]:
    'Модель учитывает матчи Лиги чемпионов и доступных национальных лиг, силу соперников и недавнюю форму команд в своих чемпионатах.',
};

const outcomeLabels: Readonly<Record<Outcome, string>> = {
  home: 'Победа хозяев',
  draw: 'Ничья',
  away: 'Победа гостей',
};

export async function MatchForecast({ match }: { match: MatchForecastFixture }) {
  const kind = statusKind(match.status);
  const unavailableTitle = 'Прогноз для этого матча недоступен';
  if (kind === 'postponed' || kind === 'cancelled') {
    return (
      <EmptyState
        title={unavailableTitle}
        text={
          kind === 'postponed'
            ? 'Матч перенесён. Прогноз привязан ко времени начала встречи.'
            : 'Матч отменён.'
        }
      />
    );
  }
  if (match.homeTeamId === null || match.awayTeamId === null) {
    return (
      <EmptyState title={unavailableTitle} text="Пара команд ещё не определена." />
    );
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
  if (!prediction) {
    return (
      <EmptyState
        title={unavailableTitle}
        text={
          kind === 'upcoming'
            ? 'Предматчевый прогноз пока не опубликован.'
            : 'Для этой встречи нет сохранённого предматчевого прогноза.'
        }
      />
    );
  }
  if (
    prediction.homeTeamId !== match.homeTeamId ||
    prediction.awayTeamId !== match.awayTeamId ||
    prediction.kickoffAt.getTime() !== match.utcDate.getTime()
  ) {
    return (
      <EmptyState
        title={unavailableTitle}
        text="Сохранённый прогноз относится к другому времени начала или другим участникам."
      />
    );
  }

  const { expectedGoals, probabilities } = prediction;
  const outcomePercentages = roundOutcomePercentages(probabilities.outcomes);
  const topScore = probabilities.topScores[0];
  const mostLikelyScoreLabel = topScore
    ? `${topScore.homeGoals} : ${topScore.awayGoals} · ${percentFormat.format(topScore.probability)}`
    : undefined;
  const inputs = modelInputs[prediction.modelVersion];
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
          {...outcomePercentages}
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
      <ScoreHeatmap
        probabilities={probabilities.probabilities}
        mostLikelyScoreLabel={mostLikelyScoreLabel}
      />
      {expectedGoals.lowData && (
        <p className="text-caption text-muted-foreground">Мало данных по командам</p>
      )}
      <details className="rounded-md border border-border px-3 py-2 text-body-sm">
        <summary className="cursor-pointer font-medium">
          Как рассчитан прогноз
        </summary>
        <div className="mt-2 space-y-3">
          {inputs && <p className="text-muted-foreground">{inputs}</p>}
          <p className="text-muted-foreground">
            Ожидаемое число голов за 90 минут —{' '}
            <strong>{goalFormat.format(expectedGoals.home)}</strong> у хозяев и{' '}
            <strong>{goalFormat.format(expectedGoals.away)}</strong> у гостей.
            Распределение Пуассона переводит эти оценки в вероятности точных счетов.
            Вероятность каждого исхода — сумма вероятностей счетов с этим исходом.
          </p>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-caption text-muted-foreground">
                Самый вероятный исход
              </dt>
              <dd className="font-medium tabular-nums">
                {outcomeLabels[probabilities.favorite]} ·{' '}
                {outcomePercentages[probabilities.favorite]}%
              </dd>
            </div>
            {mostLikelyScoreLabel && (
              <div>
                <dt className="text-caption text-muted-foreground">
                  Самый вероятный счёт
                </dt>
                <dd className="font-medium tabular-nums">{mostLikelyScoreLabel}</dd>
              </div>
            )}
            <div>
              <dt className="text-caption text-muted-foreground">Данные до</dt>
              <dd className="tabular-nums">
                <LocalTime
                  value={prediction.dataCutoff.toISOString()}
                  options={cutoffFormat}
                />
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">Версия модели</dt>
              <dd>
                <code className="font-mono text-caption break-all">
                  {prediction.modelVersion}
                </code>
              </dd>
            </div>
          </dl>
          <MethodologyLink section="match" />
        </div>
      </details>
    </section>
  );
}
