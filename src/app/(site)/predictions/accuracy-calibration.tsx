'use client';

import { useState } from 'react';

import {
  SegmentedControl,
  type SegmentOption,
} from '@/components/common/segmented-control';
import type { MatchAccuracyMetrics } from '@/lib/model/accuracy-metrics';
import type { Outcome } from '@/lib/types/football';
import { cn } from '@/lib/utils';

type CalibrationScope = 'all' | Outcome;
type CalibrationBin = MatchAccuracyMetrics['overallCalibration'][number];

const scopes: readonly SegmentOption<CalibrationScope>[] = [
  { value: 'all', label: 'Все' },
  { value: 'home', label: 'П1' },
  { value: 'draw', label: 'Х' },
  { value: 'away', label: 'П2' },
];

const ticks = [0, 20, 40, 60, 80, 100];
const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 1,
});

function rangeLabel(bin: CalibrationBin) {
  return `${Math.round(bin.lower * 100)}–${Math.round(bin.upper * 100)} %`;
}

export function AccuracyCalibration({
  calibration,
  overallCalibration,
}: Pick<MatchAccuracyMetrics, 'calibration' | 'overallCalibration'>) {
  const [scope, setScope] = useState<CalibrationScope>('all');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const bins = scope === 'all' ? overallCalibration : calibration[scope];
  const points = bins.flatMap((bin, index) => {
    if (
      bin.count === 0 ||
      bin.meanProbability === null ||
      bin.observedFrequency === null
    )
      return [];
    return [
      {
        ...bin,
        index,
        meanProbability: bin.meanProbability,
        observedFrequency: bin.observedFrequency,
      },
    ];
  });
  const maxCount = Math.max(1, ...points.map(({ count }) => count));
  const active =
    points.find(({ index }) => index === selectedIndex) ??
    points.find(({ count }) => count === maxCount);

  function changeScope(next: CalibrationScope) {
    setScope(next);
    setSelectedIndex(null);
  }

  return (
    <section
      aria-label="Калибровка"
      className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-3
        sm:p-4"
    >
      <div className="space-y-1">
        <h3 className="text-h3 font-semibold">Калибровка</h3>
        <p className="text-body-sm text-muted-foreground">
          Если модель даёт 30 %, этот исход должен сбываться примерно в 30 % случаев.
        </p>
      </div>
      <SegmentedControl
        label="Исходы калибровки"
        options={scopes}
        value={scope}
        onChange={changeScope}
        className="max-w-full flex-wrap"
      />
      <div role="group" aria-label="График калибровки" className="space-y-2">
        <p className="text-caption text-muted-foreground">Фактическая частота, %</p>
        <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 pt-3">
          <div
            aria-hidden="true"
            className="relative h-52 text-caption text-muted-foreground tabular-nums
              sm:h-64"
          >
            {ticks.map((tick) => (
              <span
                key={tick}
                className="absolute right-0 -translate-y-1/2"
                style={{ top: `${100 - tick}%` }}
              >
                {tick}
              </span>
            ))}
          </div>
          <div className="min-w-0 pr-3">
            <div className="relative h-52 sm:h-64">
              <svg
                aria-hidden="true"
                className="block h-full w-full overflow-visible"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {ticks.map((tick) => (
                  <g key={tick}>
                    <line
                      x1={0}
                      x2={100}
                      y1={tick}
                      y2={tick}
                      stroke="var(--border)"
                      vectorEffect="non-scaling-stroke"
                    />
                    <line
                      x1={tick}
                      x2={tick}
                      y1={0}
                      y2={100}
                      stroke="var(--border)"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                ))}
                <line
                  x1={0}
                  y1={100}
                  x2={100}
                  y2={0}
                  stroke="var(--muted-foreground)"
                  strokeDasharray="4 4"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {points.map((point) => {
                const selected = point.index === active?.index;
                const diameter = 8 + 14 * Math.sqrt(point.count / maxCount);
                return (
                  <button
                    key={point.index}
                    type="button"
                    aria-label={`Диапазон ${rangeLabel(point)}, прогнозов ${point.count}, модель ${percent.format(point.meanProbability)}, факт ${percent.format(point.observedFrequency)}`}
                    aria-pressed={selected}
                    onPointerEnter={() => setSelectedIndex(point.index)}
                    onFocus={() => setSelectedIndex(point.index)}
                    onClick={() => setSelectedIndex(point.index)}
                    style={{
                      left: `${point.meanProbability * 100}%`,
                      top: `${(1 - point.observedFrequency) * 100}%`,
                    }}
                    className="absolute grid size-9 -translate-x-1/2 -translate-y-1/2
                      place-items-center rounded-full focus-visible:outline-2
                      focus-visible:outline-ring aria-pressed:z-10"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'rounded-full bg-primary/80',
                        selected &&
                          'ring-2 ring-primary ring-offset-2 ring-offset-card',
                      )}
                      style={{ width: diameter, height: diameter }}
                    />
                  </button>
                );
              })}
            </div>
            <div
              aria-hidden="true"
              className="relative mt-3 h-5 text-caption text-muted-foreground
                tabular-nums"
            >
              {ticks.map((tick) => (
                <span
                  key={tick}
                  className="absolute -translate-x-1/2"
                  style={{ left: `${tick}%` }}
                >
                  {tick}
                </span>
              ))}
            </div>
          </div>
        </div>
        <p className="text-center text-caption text-muted-foreground">
          Средняя прогнозная вероятность, %
        </p>
      </div>
      <div
        className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground"
      >
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="w-5 border-t border-dashed border-muted-foreground"
          />
          Идеальная калибровка
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-full bg-primary/80" />
          Размер точки — число прогнозов
        </span>
      </div>
      {scope === 'all' && (
        <p className="text-caption text-muted-foreground">
          Каждый матч даёт три вероятности исходов.
        </p>
      )}
      {active ? (
        <div
          aria-live="polite"
          className="space-y-2 rounded-md bg-muted px-3 py-2 text-body-sm"
        >
          <p className="font-semibold">Диапазон {rangeLabel(active)}</p>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div>
              <dt className="text-caption text-muted-foreground">Прогнозов</dt>
              <dd className="font-medium tabular-nums">{active.count}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">Модель</dt>
              <dd className="font-medium tabular-nums">
                {percent.format(active.meanProbability)}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">Факт</dt>
              <dd className="font-medium tabular-nums">
                {percent.format(active.observedFrequency)}
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <p className="text-body-sm text-muted-foreground">
          Для калибровки нет доступных данных.
        </p>
      )}
    </section>
  );
}
