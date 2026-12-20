import type { MatchAccuracyMetrics } from '@/lib/model/accuracy-metrics';
import type { Outcome } from '@/lib/types/football';

const outcomes = [
  { value: 'home', label: 'П1', color: 'bg-chart-home' },
  { value: 'draw', label: 'Х', color: 'bg-chart-draw' },
  { value: 'away', label: 'П2', color: 'bg-chart-away' },
] as const;

const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 1,
});

export function AccuracyOutcomeDistribution({
  distribution,
  sampleSize,
}: {
  distribution: MatchAccuracyMetrics['outcomeDistribution'];
  sampleSize: number;
}) {
  const rows = [
    {
      label: 'Выбор наиболее вероятного исхода',
      share: (outcome: Outcome) => distribution[outcome].favoriteCount / sampleSize,
    },
    {
      label: 'Средние вероятности модели',
      share: (outcome: Outcome) => distribution[outcome].meanProbability,
    },
    {
      label: 'Фактические исходы',
      share: (outcome: Outcome) => distribution[outcome].observedFrequency,
    },
  ];

  return (
    <section
      aria-label="Распределение исходов"
      className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-3
        sm:p-4"
    >
      <h3 className="text-h3 font-semibold">Распределение исходов</h3>
      {rows.map(({ label, share }) => {
        const entries = outcomes.map((outcome) => ({
          ...outcome,
          share: share(outcome.value),
        }));
        return (
          <div key={label} className="space-y-2">
            <p className="text-body-sm text-muted-foreground">{label}</p>
            <div
              role="img"
              aria-label={`${label}: ${entries.map((entry) => `${entry.label} ${percent.format(entry.share)}`).join(', ')}`}
              className="flex h-3 overflow-hidden rounded-full bg-muted"
            >
              {entries
                .filter(({ share }) => share > 0)
                .map((entry) => (
                  <span
                    key={entry.value}
                    className={entry.color}
                    style={{ flexGrow: entry.share }}
                  />
                ))}
            </div>
            <div
              aria-hidden="true"
              className="grid grid-cols-3 gap-1 text-caption tabular-nums"
            >
              {entries.map((entry) => (
                <span
                  key={entry.value}
                  className="flex min-w-0 flex-wrap items-center justify-center
                    gap-1"
                >
                  <span className={`size-2.5 shrink-0 rounded-xs ${entry.color}`} />
                  {entry.label} {percent.format(entry.share)}
                </span>
              ))}
            </div>
          </div>
        );
      })}
      <p className="text-caption text-muted-foreground">
        П1 — победа хозяев, Х — ничья, П2 — победа гостей.
      </p>
    </section>
  );
}

export function AccuracyTopScores({
  topThree,
}: {
  topThree: MatchAccuracyMetrics['topThreeScore'];
}) {
  return (
    <section
      aria-label="Точный счёт"
      className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-3
        sm:p-4"
    >
      <h3 className="text-h3 font-semibold">Точный счёт в топ-3</h3>
      {topThree.accuracy === null ? (
        <p className="text-body-sm text-muted-foreground">
          Нет сохранённых вариантов точного счёта для оценки.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
            <strong className="text-display font-semibold">
              {percent.format(topThree.accuracy)}
            </strong>
            <span className="text-body-sm text-muted-foreground">
              {topThree.correctCount} из {topThree.sampleSize}
            </span>
          </div>
          <div
            aria-hidden="true"
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full bg-primary"
              style={{ width: `${topThree.accuracy * 100}%` }}
            />
          </div>
          <p className="text-caption text-muted-foreground">
            Счёт за 90 минут совпал с одним из трёх наиболее вероятных вариантов.
          </p>
        </>
      )}
    </section>
  );
}
