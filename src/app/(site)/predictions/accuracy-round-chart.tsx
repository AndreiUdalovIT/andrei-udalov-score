'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type PointerEvent } from 'react';

import { Button } from '@/components/ui/button';
import type { AccuracyRound } from '@/server/queries/accuracy-metrics';

const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 1,
});
const ticks = [0, 25, 50, 75, 100];
const randomAccuracy = 1 / 3;
const series = [
  {
    key: 'alwaysHomeAccuracy',
    label: 'Всегда П1',
    color: 'var(--chart-away)',
    dash: '6 4',
  },
  { key: 'accuracy', label: 'Модель', color: 'var(--primary)', dash: undefined },
] as const;
const chartClass =
  'min-w-0 space-y-3 rounded-lg border border-border bg-card p-3 sm:p-4';

export function AccuracyRoundChart({
  rounds,
  sampleSize,
  allTournaments,
}: {
  rounds: readonly AccuracyRound[];
  sampleSize: number;
  allTournaments: boolean;
}) {
  const [selectedMatchday, setSelectedMatchday] = useState<number | null>(null);
  const first = rounds[0];
  const last = rounds.at(-1);
  if (!first || !last) {
    return (
      <section aria-label="Точность по турам" className={chartClass}>
        <h3 className="text-h3 font-semibold">Угаданные исходы по турам</h3>
        <p className="text-body-sm text-muted-foreground">
          За этот период нет оценённых матчей с номером тура регулярного чемпионата
          или общего этапа ЛЧ.
        </p>
      </section>
    );
  }

  const min = first.matchday;
  const max = last.matchday;
  const range = max - min;
  const selectedIndex = rounds.findIndex(
    ({ matchday }) => matchday === selectedMatchday,
  );
  const activeIndex = selectedIndex < 0 ? rounds.length - 1 : selectedIndex;
  const active = rounds[activeIndex]!;
  const evaluated = rounds.reduce((sum, round) => sum + round.sampleSize, 0);
  const x = (matchday: number) =>
    range === 0 ? 50 : ((matchday - min) / range) * 100;
  const y = (value: number) => (1 - value) * 100;
  const labelCount = Math.min(5, range + 1);
  const xLabels = Array.from({ length: labelCount }, (_, index) =>
    labelCount === 1 ? min : min + Math.round((range * index) / (labelCount - 1)),
  );
  function path(key: (typeof series)[number]['key']) {
    return rounds
      .map((round, index) => {
        const previous = rounds[index - 1];
        const command = previous?.matchday === round.matchday - 1 ? 'L' : 'M';
        return `${command} ${x(round.matchday)} ${y(round[key])}`;
      })
      .join(' ');
  }

  function selectRound(event: PointerEvent<SVGSVGElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const relative = Math.min(1, Math.max(0, (event.clientX - left) / width));
    const target = min + relative * range;
    const nearest = rounds.reduce((best, round) =>
      Math.abs(round.matchday - target) < Math.abs(best.matchday - target)
        ? round
        : best,
    );
    setSelectedMatchday(nearest.matchday);
  }

  return (
    <section aria-label="Точность по турам" className={chartClass}>
      <div className="space-y-1">
        <h3 className="text-h3 font-semibold">Угаданные исходы по турам</h3>
        <p className="text-body-sm text-muted-foreground">
          На графике {evaluated} из {sampleSize} оценённых матчей регулярных
          чемпионатов и общего этапа ЛЧ.
          {allTournaments && ' Одинаковые номера туров разных турниров объединены.'}
        </p>
      </div>
      <div
        className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground"
      >
        {[
          series[1],
          series[0],
          {
            label: 'Случайный выбор',
            color: 'var(--muted-foreground)',
            dash: '2 3',
          },
        ].map(({ label, color, dash }) => (
          <span key={label} className="flex items-center gap-1.5">
            <svg aria-hidden="true" width="18" height="8" className="shrink-0">
              <line
                x1={1}
                x2={17}
                y1={4}
                y2={4}
                stroke={color}
                strokeWidth={2}
                strokeDasharray={dash}
                strokeLinecap="round"
              />
            </svg>
            {label}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 pt-2">
        <div
          aria-hidden="true"
          className="relative h-40 text-caption text-muted-foreground tabular-nums
            sm:h-56"
        >
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: `${100 - tick}%` }}
            >
              {tick}%
            </span>
          ))}
        </div>
        <div className="min-w-0 pr-2">
          <div className="relative h-40 sm:h-56">
            <svg
              aria-hidden="true"
              className="block h-full w-full touch-pan-y overflow-visible"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              onPointerMove={(event) => {
                if (event.pointerType === 'mouse') selectRound(event);
              }}
              onPointerDown={selectRound}
            >
              <rect width={100} height={100} fill="transparent" />
              {ticks.map((tick) => (
                <line
                  key={tick}
                  x1={0}
                  x2={100}
                  y1={100 - tick}
                  y2={100 - tick}
                  stroke="var(--border)"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <line
                x1={0}
                x2={100}
                y1={y(randomAccuracy)}
                y2={y(randomAccuracy)}
                stroke="var(--muted-foreground)"
                strokeDasharray="2 3"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={x(active.matchday)}
                x2={x(active.matchday)}
                y1={0}
                y2={100}
                stroke="var(--muted-foreground)"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
              {series.map(({ key, color, dash }) => (
                <path
                  key={key}
                  data-series={key}
                  d={path(key)}
                  fill="none"
                  stroke={color}
                  strokeWidth={2}
                  strokeDasharray={dash}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>
            {series.flatMap(({ key, color }) =>
              rounds.map((round) => (
                <span
                  key={`${key}-${round.matchday}`}
                  aria-hidden="true"
                  className={
                    round.matchday === active.matchday
                      ? `pointer-events-none absolute size-2.5 -translate-x-1/2
                        -translate-y-1/2 rounded-full border border-card`
                      : `pointer-events-none absolute size-1.5 -translate-x-1/2
                        -translate-y-1/2 rounded-full`
                  }
                  style={{
                    left: `${x(round.matchday)}%`,
                    top: `${y(round[key])}%`,
                    backgroundColor: color,
                  }}
                />
              )),
            )}
          </div>
          <div
            aria-hidden="true"
            className="relative mt-2 h-5 text-caption text-muted-foreground
              tabular-nums"
          >
            {xLabels.map((matchday, index) => (
              <span
                key={matchday}
                className="absolute"
                style={{
                  left: `${x(matchday)}%`,
                  transform:
                    labelCount === 1
                      ? 'translateX(-50%)'
                      : index === 0
                        ? undefined
                        : index === labelCount - 1
                          ? 'translateX(-100%)'
                          : 'translateX(-50%)',
                }}
              >
                {matchday}
              </span>
            ))}
          </div>
        </div>
      </div>
      {rounds.length < range + 1 && (
        <p className="text-caption text-muted-foreground">
          Разрывы на графике обозначают туры без оценённых прогнозов за выбранный
          период.
        </p>
      )}
      <div className="space-y-2 border-t border-border pt-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Предыдущий тур точности"
            disabled={activeIndex === 0}
            onClick={() => setSelectedMatchday(rounds[activeIndex - 1]!.matchday)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <span className="min-w-16 text-center text-body-sm font-semibold">
            Тур {active.matchday}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Следующий тур точности"
            disabled={activeIndex === rounds.length - 1}
            onClick={() => setSelectedMatchday(rounds[activeIndex + 1]!.matchday)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <dl
          aria-label={`Значения за тур ${active.matchday}`}
          aria-live="polite"
          className="grid grid-cols-2 gap-2 sm:grid-cols-3"
        >
          <div className="min-w-0 space-y-0.5 rounded-md bg-muted px-2.5 py-2">
            <dt className="text-caption text-muted-foreground">Модель</dt>
            <dd className="text-body-sm font-semibold tabular-nums">
              {percent.format(active.accuracy)}
            </dd>
            <dd className="text-caption text-muted-foreground tabular-nums">
              {active.correctCount} из {active.sampleSize}
            </dd>
          </div>
          <div className="min-w-0 space-y-0.5 rounded-md bg-muted px-2.5 py-2">
            <dt className="text-caption text-muted-foreground">Всегда П1</dt>
            <dd className="text-body-sm font-semibold tabular-nums">
              {percent.format(active.alwaysHomeAccuracy)}
            </dd>
          </div>
          <div className="min-w-0 space-y-0.5 rounded-md bg-muted px-2.5 py-2">
            <dt className="text-caption text-muted-foreground">Случайный выбор</dt>
            <dd className="text-body-sm font-semibold tabular-nums">
              {percent.format(randomAccuracy)}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
