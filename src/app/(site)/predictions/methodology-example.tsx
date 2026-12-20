import { PredictionBar } from '@/components/football/prediction-bar';
import { predictionModelConfig } from '@/lib/config/model-predictions';
import { calculateMatchProbabilities } from '@/lib/model/match-probabilities';

import { ScoreHeatmap } from '../matches/[id]/score-heatmap';

const homeRate = 1.5 * 1.2 * 1;
const awayRate = 1.2 * 1 * 0.75;
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 1,
});

export function MethodologyExample() {
  const probabilities = calculateMatchProbabilities(
    homeRate,
    awayRate,
    predictionModelConfig.distribution,
  )!;
  const top = probabilities.topScores[0]!;

  return (
    <section
      aria-label="Пример расчёта матча"
      className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-3
        sm:p-4"
    >
      <div className="space-y-1">
        <h4 className="text-h3 font-semibold">Пример расчёта матча</h4>
        <p className="text-body-sm text-muted-foreground">
          Условные коэффициенты двух команд для демонстрации базовой модели.
        </p>
      </div>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-md bg-muted p-3">
          <dt className="text-caption text-muted-foreground">
            Ожидаемые голы хозяев (λ)
          </dt>
          <dd className="text-body-sm tabular-nums">
            1,5 × 1,2 × 1 ={' '}
            <strong className="font-semibold">{number.format(homeRate)}</strong>
          </dd>
        </div>
        <div className="rounded-md bg-muted p-3">
          <dt className="text-caption text-muted-foreground">
            Ожидаемые голы гостей (λ)
          </dt>
          <dd className="text-body-sm tabular-nums">
            1,2 × 1 × 0,75 ={' '}
            <strong className="font-semibold">{number.format(awayRate)}</strong>
          </dd>
        </div>
      </dl>
      <p className="text-body-sm text-muted-foreground">
        Для счёта 1 : 0 перемножаем вероятность одного гола хозяев при λ ={' '}
        {number.format(homeRate)} и вероятность нуля голов гостей при λ ={' '}
        {number.format(awayRate)}. Получаем{' '}
        {percent.format(probabilities.probabilities[1]![0]!)}.
      </p>
      <ScoreHeatmap
        probabilities={probabilities.probabilities}
        mostLikelyScoreLabel={`${top.homeGoals} : ${top.awayGoals} · ${percent.format(top.probability)}`}
      />
      <div className="space-y-2 border-t border-border pt-3">
        <h4 className="text-h3 font-semibold">Вероятности исходов</h4>
        <div
          aria-hidden="true"
          className="flex justify-between gap-2 text-caption text-muted-foreground"
        >
          <span>П1 · Хозяева</span>
          <span>Х · Ничья</span>
          <span>П2 · Гости</span>
        </div>
        <PredictionBar
          {...probabilities.percentages}
          favorite={probabilities.favorite}
        />
        <dl className="grid grid-cols-2 gap-2 pt-2">
          <div>
            <dt className="text-caption text-muted-foreground">Больше 2,5 гола</dt>
            <dd className="font-semibold tabular-nums">
              {percent.format(probabilities.over25)}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">Обе забьют</dt>
            <dd className="font-semibold tabular-nums">
              {percent.format(probabilities.bothTeamsToScore)}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
