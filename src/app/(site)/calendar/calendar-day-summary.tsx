import type { MatchRowProps } from '@/components/football/match-row';

const percentFormat = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 0,
});

export function CalendarDaySummary({
  matches,
}: {
  matches: readonly Pick<MatchRowProps, 'status' | 'prediction'>[];
}) {
  const finished = matches.filter(({ status }) => status === 'FINISHED');
  if (finished.length === 0) return null;

  const evaluated = finished.flatMap(({ prediction }) =>
    prediction?.outcome == null ? [] : [prediction],
  );
  const correct = evaluated.filter(
    ({ favorite, outcome }) => favorite === outcome,
  ).length;
  const accuracy = evaluated.length ? correct / evaluated.length : null;
  const missing = finished.length - evaluated.length;

  return (
    <section
      aria-label="Итоги прогнозов за день"
      className="space-y-2 rounded-lg border border-border bg-card px-3 py-3 sm:px-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-body-sm font-semibold">Итоги прогнозов</h3>
        <p className="text-caption text-muted-foreground tabular-nums">
          Завершено {finished.length} из {matches.length}
        </p>
      </div>
      {accuracy === null ? (
        <p className="text-body-sm text-muted-foreground">Нет оценённых прогнозов</p>
      ) : (
        <>
          <div
            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1
              tabular-nums"
          >
            <p className="text-body-sm">
              Угадано исходов:{' '}
              <strong className="font-semibold">
                {correct} из {evaluated.length}
              </strong>
            </p>
            <strong className="text-body font-semibold">
              {percentFormat.format(accuracy)}
            </strong>
          </div>
          <div
            aria-hidden="true"
            className="h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full bg-win" style={{ width: `${accuracy * 100}%` }} />
          </div>
        </>
      )}
      {missing > 0 && (
        <p className="text-caption text-muted-foreground tabular-nums">
          Без оценки: {missing}
        </p>
      )}
    </section>
  );
}
