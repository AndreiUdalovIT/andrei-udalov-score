import type { ScoreDistribution } from '@/lib/model/score-distribution';
import { cn } from '@/lib/utils';

const goals = [0, 1, 2, 3, 4, 5] as const;
const firstHiddenGoal = goals.length;
const minimumDisplayedProbability = 0.001;
const percent = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

function formatChance(probability: number) {
  return probability > 0 && probability < minimumDisplayedProbability
    ? '<0,1%'
    : `${percent.format(probability * 100)}%`;
}

export function ScoreHeatmap({
  probabilities,
  mostLikelyScoreLabel,
}: Pick<ScoreDistribution, 'probabilities'> & { mostLikelyScoreLabel?: string }) {
  if (!probabilities?.[0]?.length) return null;

  const rows = goals.map((home) =>
    goals.map((away) => probabilities[home]?.[away] ?? 0),
  );
  const values = rows.flat();
  const max = Math.max(...values);
  const displayedMass = values.reduce((total, value) => total + value, 0);
  const outside = Math.max(0, 1 - displayedMass);

  return (
    <section
      aria-labelledby="score-heatmap-title"
      className="space-y-2 border-t border-border pt-3"
    >
      <div className="flex max-w-144 flex-wrap items-center justify-between gap-2">
        <h3 id="score-heatmap-title" className="text-h3">
          Вероятности точного счёта
        </h3>
        {mostLikelyScoreLabel && (
          <dl className="rounded-md border border-border bg-muted/50 px-3 py-1.5">
            <dt className="text-caption text-muted-foreground">
              Самый вероятный счёт
            </dt>
            <dd className="text-score tabular-nums">{mostLikelyScoreLabel}</dd>
          </dl>
        )}
      </div>
      <table
        aria-labelledby="score-heatmap-title"
        className="w-full max-w-144 table-fixed border-separate border-spacing-0.5
          text-center text-caption tabular-nums sm:border-spacing-1"
      >
        <colgroup>
          <col className="w-12 sm:w-16" />
        </colgroup>
        <colgroup span={goals.length} />
        <thead className="text-muted-foreground">
          <tr>
            <td />
            <th scope="colgroup" colSpan={goals.length} className="font-medium">
              Гости
            </th>
          </tr>
          <tr>
            <th scope="col" className="text-micro font-medium">
              Хозяева
            </th>
            {goals.map((away) => (
              <th scope="col" key={away} className="font-medium">
                {away}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, home) => (
            <tr key={home}>
              <th scope="row" className="font-medium text-muted-foreground">
                {home}
              </th>
              {row.map((value, away) => {
                const intensity = max > 0 ? Math.round((42 * value) / max) : 0;

                return (
                  <td
                    key={away}
                    title={`${home}:${away} — ${formatChance(value)}`}
                    className={cn(
                      'h-8 rounded-sm text-[10px] whitespace-nowrap sm:text-caption',
                      value > 0 && value === max && 'font-bold',
                    )}
                    style={{
                      backgroundColor: `color-mix(in oklab, var(--chart-home) ${intensity}%, var(--muted))`,
                    }}
                  >
                    {formatChance(value)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {outside >= minimumDisplayedProbability && (
        <p className="text-caption text-muted-foreground">
          {firstHiddenGoal}+ голов хотя бы у одной команды — {formatChance(outside)}
        </p>
      )}
    </section>
  );
}
