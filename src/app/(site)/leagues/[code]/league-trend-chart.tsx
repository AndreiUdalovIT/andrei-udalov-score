'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type PointerEvent } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { SegmentedControl } from '@/components/common/segmented-control';
import { Button } from '@/components/ui/button';

import type {
  StandingsPaceReference,
  StandingsTrendSeries,
} from '@/lib/football/standings-trend';
import type { StandingsHistoryGap } from '@/server/queries/standings-history';

import { standingsHistorySourceLabels } from './league-chart-selection';
import { LeagueRoundComparison } from './league-round-comparison';

export type {
  StandingsTrendPoint as LeagueTrendPoint,
  StandingsTrendSeries as LeagueTrendSeries,
} from '@/lib/football/standings-trend';

const metrics = [
  { value: 'position', label: 'Место' },
  { value: 'points', label: 'Очки' },
  { value: 'goalsFor', label: 'Забито' },
  { value: 'goalsAgainst', label: 'Пропущено' },
] as const;

type Metric = (typeof metrics)[number]['value'];

const standingsMetrics = metrics.filter(
  ({ value }) => value === 'position' || value === 'points',
);

const paceFormat = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const palette = [
  { color: 'var(--chart-1)', dash: undefined },
  { color: 'var(--chart-2)', dash: '6 3' },
  { color: 'var(--chart-3)', dash: '2 3' },
  { color: 'var(--chart-5)', dash: '8 3 2 3' },
] as const;

function valueAxis(
  metric: Metric | 'pointsPerMatch',
  values: number[],
  teamCount: number,
) {
  if (metric === 'pointsPerMatch') {
    return { ticks: [0, 1, 2, 3], y: (value: number) => (100 * (3 - value)) / 3 };
  }

  if (metric === 'position') {
    const max = Math.max(2, teamCount, ...values);
    const step = Math.ceil(max / 4);
    const ticks = new Set([
      1,
      ...Array.from(
        { length: Math.floor(max / step) },
        (_, index) => (index + 1) * step,
      ),
      max,
    ]);
    return {
      ticks: [...ticks],
      y: (value: number) => (100 * (value - 1)) / (max - 1),
    };
  }

  const low = Math.min(0, ...values);
  const high = Math.max(1, ...values);
  const step = Math.ceil((high - low) / 4);
  const min = Math.floor(low / step) * step;
  const max = Math.ceil(high / step) * step;
  return {
    ticks: Array.from(
      { length: (max - min) / step + 1 },
      (_, index) => min + index * step,
    ),
    y: (value: number) => (100 * (max - value)) / (max - min),
  };
}

function gapDescription({
  expectedMatches,
  knownMatches,
  completedMatches,
}: StandingsHistoryGap) {
  if (knownMatches !== expectedMatches) {
    return `Не удалось подтвердить расписание тура. Ожидается ${expectedMatches} матчей, сохранено ${knownMatches}.`;
  }
  if (completedMatches < expectedMatches) {
    return `Тур ещё не завершён. Завершено ${completedMatches} из ${expectedMatches} матчей.`;
  }
  return 'Тур завершён. Снимок таблицы пока недоступен.';
}

type ChartHeading = {
  title?: string;
  description?: string;
};

type StandingsChartProps = ChartHeading & {
  kind?: 'standings';
  series: readonly StandingsTrendSeries[];
  teamCount: number;
  gaps?: readonly StandingsHistoryGap[];
  showGoalMetrics?: boolean;
  paceReferences?: readonly StandingsPaceReference[];
  fixedMetric?: 'position' | 'points';
};

type MatchPaceChartProps = ChartHeading & {
  kind: 'match-pace';
  series: readonly {
    team: StandingsTrendSeries['team'];
    values: readonly number[];
  }[];
};

export function LeagueTrendChart(props: StandingsChartProps | MatchPaceChartProps) {
  const matchPace = props.kind === 'match-pace';
  const standings = matchPace ? undefined : props;
  const gaps = standings?.gaps ?? [];
  const paceReferences = standings?.paceReferences ?? [];
  const [selectedMetric, setMetric] = useState<Metric>('position');
  const metric = standings?.fixedMetric ?? selectedMetric;
  const [chosenRound, setChosenRound] = useState<number | null>(null);
  const [chosenPace, setChosenPace] =
    useState<StandingsPaceReference['value']>('average');
  const chartSeries = matchPace
    ? props.series
    : props.series.map(({ team, rounds }) => ({
        team,
        values: rounds.map((point) => point?.[metric] ?? null),
      }));
  const roundCount = Math.max(0, ...chartSeries.map(({ values }) => values.length));
  const values = chartSeries.flatMap(({ values }) =>
    values.filter((value) => value !== null),
  );
  const title = props.title ?? 'Динамика по турам';
  const heading = props.title && (
    <div className="space-y-1">
      <h2 className="text-h2 font-semibold">{props.title}</h2>
      {props.description && (
        <p className="text-body-sm text-muted-foreground">{props.description}</p>
      )}
    </div>
  );
  const chartClass =
    'min-w-0 space-y-4 rounded-lg border border-border bg-card p-3 sm:p-4';
  if (values.length === 0) {
    const empty = (
      <EmptyState
        title="Для выбранных команд пока нет данных на графике"
        variant={props.title ? 'dashed' : 'card'}
      />
    );
    return props.title ? (
      <section aria-label={title} className={chartClass}>
        {heading}
        {empty}
      </section>
    ) : (
      empty
    );
  }

  const activeRound = Math.min(chosenRound ?? roundCount - 1, roundCount - 1);
  const activeGap = gaps.find(({ matchday }) => matchday === activeRound + 1);
  const halfRoundWidth = roundCount === 1 ? 50 : 50 / (roundCount - 1);
  const activeSource = standings?.series
    .map(({ rounds }) => rounds[activeRound]?.source)
    .find((source) => source !== undefined);
  const pace =
    !matchPace && metric === 'points'
      ? (paceReferences.find(({ value }) => value === chosenPace) ??
        paceReferences[0])
      : undefined;
  const pacePoints = pace
    ? (standings?.series[0]?.rounds ?? []).map((point) =>
        point ? point.playedGames * pace.pointsPerMatch : null,
      )
    : [];
  const activePacePoints = pacePoints[activeRound] ?? null;
  const axis = valueAxis(
    matchPace ? 'pointsPerMatch' : metric,
    [...values, ...pacePoints.filter((point) => point !== null)],
    standings?.teamCount ?? 0,
  );
  const x = (index: number) =>
    roundCount === 1 ? 50 : (100 * index) / (roundCount - 1);
  const xStep = Math.max(1, Math.ceil(roundCount / 5));
  const xLabels = Array.from({ length: roundCount }, (_, index) => index).filter(
    (index) => index % xStep === 0 || index === roundCount - 1,
  );
  const plotLine = (points: readonly (number | null)[]) =>
    points
      .map((value, index) => {
        const previous = points[index - 1];
        return value === null
          ? ''
          : `${previous != null ? 'L' : 'M'} ${x(index)} ${axis.y(value)}`;
      })
      .join(' ');
  const lines = chartSeries.map(({ team, values }, index) => ({
    team,
    values,
    paint: palette[index] ?? palette[0],
    path: plotLine(values),
  }));

  function selectRound(event: PointerEvent<SVGSVGElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const relative = Math.min(1, Math.max(0, (event.clientX - left) / width));
    setChosenRound(Math.round(relative * (roundCount - 1)));
  }

  return (
    <section aria-label={title} className={chartClass}>
      {heading}
      {standings && !standings.fixedMetric && (
        <SegmentedControl
          label="Показатель графика"
          options={standings.showGoalMetrics === false ? standingsMetrics : metrics}
          value={metric}
          onChange={setMetric}
          className="max-w-full flex-wrap"
        />
      )}
      {pace && (
        <div className="space-y-2">
          {paceReferences.length > 1 && (
            <SegmentedControl
              label="Ориентир темпа"
              options={paceReferences}
              value={pace.value}
              onChange={setChosenPace}
              className="max-w-full flex-wrap"
            />
          )}
          <p className="text-caption text-muted-foreground">
            Темп по последнему снимку таблицы —{' '}
            {paceFormat.format(pace.pointsPerMatch)} очка за матч.
          </p>
        </div>
      )}
      <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 pt-2">
        <div
          aria-hidden="true"
          className="relative h-52 text-caption text-muted-foreground tabular-nums
            sm:h-64"
        >
          {axis.ticks.map((value) => (
            <span
              key={value}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: `${axis.y(value)}%` }}
            >
              {value}
            </span>
          ))}
        </div>
        <div className="min-w-0 pr-2">
          <div className="relative h-52 sm:h-64">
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
              {gaps.map(({ matchday }) => {
                const center = x(matchday - 1);
                const left = Math.max(0, center - halfRoundWidth);
                const right = Math.min(100, center + halfRoundWidth);
                return (
                  <rect
                    key={matchday}
                    data-gap-round={matchday}
                    x={left}
                    width={right - left}
                    height={100}
                    fill="var(--muted-foreground)"
                    fillOpacity={0.17}
                  />
                );
              })}
              {axis.ticks.map((value) => (
                <line
                  key={value}
                  x1={0}
                  x2={100}
                  y1={axis.y(value)}
                  y2={axis.y(value)}
                  stroke="var(--border)"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <line
                x1={x(activeRound)}
                x2={x(activeRound)}
                y1={0}
                y2={100}
                stroke="var(--muted-foreground)"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
              {pace && (
                <path
                  d={plotLine(pacePoints)}
                  fill="none"
                  stroke="var(--muted-foreground)"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {lines.map(({ team, path, paint }) => (
                <path
                  key={team.id}
                  data-team-id={team.id}
                  d={path}
                  fill="none"
                  stroke={paint.color}
                  strokeWidth={2}
                  strokeDasharray={paint.dash}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>
            {pacePoints.map(
              (value, index) =>
                value !== null && (
                  <span
                    key={index}
                    aria-hidden="true"
                    className="pointer-events-none absolute size-1.5 -translate-x-1/2
                      -translate-y-1/2 rounded-full border border-muted-foreground
                      bg-card"
                    style={{ left: `${x(index)}%`, top: `${axis.y(value)}%` }}
                  />
                ),
            )}
            {lines.flatMap(({ team, values, paint }) =>
              values.map(
                (value, index) =>
                  value !== null && (
                    <span
                      key={`${team.id}-${index}`}
                      aria-hidden="true"
                      className={
                        index === activeRound
                          ? `pointer-events-none absolute size-2.5 -translate-x-1/2
                            -translate-y-1/2 rounded-full border border-card`
                          : `pointer-events-none absolute size-1 -translate-x-1/2
                            -translate-y-1/2 rounded-full`
                      }
                      style={{
                        left: `${x(index)}%`,
                        top: `${axis.y(value)}%`,
                        backgroundColor: paint.color,
                      }}
                    />
                  ),
              ),
            )}
          </div>
          <div
            aria-hidden="true"
            className="relative mt-2 h-4 text-caption text-muted-foreground
              tabular-nums"
          >
            {xLabels.map((index) => (
              <span
                key={index}
                className="absolute"
                style={{
                  left: `${x(index)}%`,
                  transform:
                    x(index) === 0
                      ? undefined
                      : x(index) === 100
                        ? 'translateX(-100%)'
                        : 'translateX(-50%)',
                }}
              >
                {index + 1}
              </span>
            ))}
          </div>
        </div>
      </div>
      {gaps.length > 0 && (
        <p className="text-caption text-muted-foreground">
          Выбери выделенный тур, чтобы увидеть причину пропуска.
        </p>
      )}
      <div className="space-y-2 border-t border-border pt-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={
              matchPace ? 'Предыдущий матч на графике' : 'Предыдущий тур на графике'
            }
            disabled={activeRound === 0}
            onClick={() => setChosenRound(activeRound - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <span className="min-w-16 text-center text-body-sm font-semibold">
            {matchPace ? 'Матч' : 'Тур'} {activeRound + 1}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={
              matchPace ? 'Следующий матч на графике' : 'Следующий тур на графике'
            }
            disabled={activeRound === roundCount - 1}
            onClick={() => setChosenRound(activeRound + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        {activeGap && (
          <p className="text-body-sm text-muted-foreground">
            {gapDescription(activeGap)}
          </p>
        )}
        <dl
          aria-label={
            matchPace
              ? `Значения после матча ${activeRound + 1}`
              : `Значения за тур ${activeRound + 1}`
          }
          className="grid gap-2 sm:grid-cols-2"
        >
          {lines.map(({ team, values, paint }) => (
            <div
              key={team.id}
              className="flex min-w-0 items-center justify-between gap-2 rounded-md
                bg-muted px-2.5 py-1.5 text-body-sm"
            >
              <dt className="flex min-w-0 items-center gap-2">
                <svg aria-hidden="true" width="18" height="8" className="shrink-0">
                  <line
                    x1={1}
                    x2={17}
                    y1={4}
                    y2={4}
                    stroke={paint.color}
                    strokeWidth={2}
                    strokeDasharray={paint.dash}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="min-w-0 wrap-break-word">{team.name}</span>
              </dt>
              <dd className="shrink-0 font-semibold tabular-nums">
                {values[activeRound] == null
                  ? 'Нет данных'
                  : matchPace
                    ? paceFormat.format(values[activeRound])
                    : values[activeRound]}
              </dd>
            </div>
          ))}
          {pace && (
            <div
              className="flex min-w-0 items-center justify-between gap-2 rounded-md
                bg-muted px-2.5 py-1.5 text-body-sm"
            >
              <dt className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className="w-4 shrink-0 border-t-2 border-dashed
                    border-muted-foreground"
                />
                <span className="min-w-0 wrap-break-word">{pace.label}</span>
              </dt>
              <dd className="shrink-0 font-semibold tabular-nums">
                {activePacePoints === null
                  ? '—'
                  : paceFormat.format(activePacePoints)}
              </dd>
            </div>
          )}
        </dl>
        {activeSource && (
          <p className="text-caption text-muted-foreground">
            {standingsHistorySourceLabels[activeSource]}
            {activeSource === 'reconstructed' && ' · очки до вычета штрафов'}
          </p>
        )}
      </div>
      {standings && !standings.fixedMetric && standings.series.length === 2 && (
        <LeagueRoundComparison series={standings.series} roundIndex={activeRound} />
      )}
    </section>
  );
}
