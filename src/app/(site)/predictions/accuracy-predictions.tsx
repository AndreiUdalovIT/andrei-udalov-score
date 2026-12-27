import { Suspense } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LocalTime } from '@/components/common/local-time';
import { MethodologyLink } from '@/components/football/methodology-link';
import { Skeleton } from '@/components/ui/skeleton';

import { MatchFeedBoundary } from '../match-feed-boundary';
import { AccuracyCalibration } from './accuracy-calibration';
import { AccuracyControls } from './accuracy-controls';
import { AccuracyOutcomeDistribution, AccuracyTopScores } from './accuracy-outcomes';
import { AccuracyRoundChart } from './accuracy-round-chart';
import { accuracyHref, type AccuracySelection } from './accuracy-selection';
import { AccuracyTournamentTable } from './accuracy-tournament-table';
import { AccuracyUnexpectedResults } from './accuracy-unexpected-results';

const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 0,
});
const score = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

async function AccuracyValues({ selection }: { selection: AccuracySelection }) {
  if (!process.env.DATABASE_URL) {
    return <ErrorState title="Данные точности модели недоступны" />;
  }

  const { getSiteAccuracyReport } =
    await import('@/server/queries/accuracy-metrics');
  const { asOf, summary, roundAccuracy, unexpectedMatches, tournamentAccuracy } =
    await getSiteAccuracyReport(selection.period, selection.competition);
  const tournamentTable = (
    <AccuracyTournamentTable selection={selection} accuracy={tournamentAccuracy} />
  );
  const { sampleSize, correctCount, metrics } = summary;
  if (!metrics) {
    return (
      <div className="min-w-0 space-y-4">
        <EmptyState title="За этот период ещё нет завершённых матчей с опубликованным прогнозом" />
        {tournamentTable}
      </div>
    );
  }

  const { accuracyInterval95, baselines } = metrics;
  const cards = [
    {
      label: 'Угадано исходов',
      value: String(correctCount),
      suffix: `из ${sampleSize}`,
      note: `${percent.format(metrics.accuracy)} · 95%-й интервал: ${percent.format(accuracyInterval95.lower)}–${percent.format(accuracyInterval95.upper)}`,
    },
    {
      label: 'Brier score',
      value: score.format(metrics.brierScore),
      note: 'Меньше — лучше (от 0 до 2).',
    },
    {
      label: 'Равные шансы',
      value: score.format(baselines.uniformBrierScore),
      suffix: 'Brier',
      note: 'По одной трети на каждый исход.',
    },
    {
      label: 'Всегда победа хозяев',
      value: percent.format(baselines.alwaysHome.accuracy),
      note: `Brier ${score.format(baselines.alwaysHome.brierScore)}`,
    },
  ];

  return (
    <div className="min-w-0 space-y-3">
      <p className="text-body-sm text-muted-foreground">
        Оценка опубликованных прогнозов всех публичных версий модели по результатам
        за 90 минут. Данные на{' '}
        <LocalTime
          value={asOf.toISOString()}
          options={{ dateStyle: 'medium', timeStyle: 'short' }}
        />
        .
      </p>
      <dl
        aria-label="Сводка точности"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {cards.map(({ label, value, suffix, note }) => (
          <div
            key={label}
            className="min-w-0 space-y-1.5 rounded-lg border border-border bg-card
              p-3 sm:p-4"
          >
            <dt className="text-caption text-muted-foreground">{label}</dt>
            <dd
              className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1
                tabular-nums"
            >
              <strong
                className="text-[1.5rem] leading-tight font-semibold sm:text-display"
              >
                {value}
              </strong>
              {suffix && (
                <span className="text-body-sm text-muted-foreground">{suffix}</span>
              )}
            </dd>
            <dd className="text-caption text-muted-foreground">{note}</dd>
          </div>
        ))}
      </dl>
      <div
        className="grid min-w-0 items-start gap-4
          lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]"
      >
        <AccuracyCalibration
          calibration={metrics.calibration}
          overallCalibration={metrics.overallCalibration}
        />
        <div className="min-w-0 space-y-4">
          <AccuracyOutcomeDistribution
            distribution={metrics.outcomeDistribution}
            sampleSize={sampleSize}
          />
          <AccuracyTopScores topThree={metrics.topThreeScore} />
        </div>
      </div>
      <AccuracyRoundChart
        rounds={roundAccuracy}
        sampleSize={sampleSize}
        allTournaments={selection.competition === null}
      />
      {tournamentTable}
      <AccuracyUnexpectedResults
        results={metrics.unexpectedResults}
        matches={unexpectedMatches}
        sampleSize={sampleSize}
      />
    </div>
  );
}

export function AccuracyPredictions({
  selection,
}: {
  selection: AccuracySelection;
}) {
  return (
    <div className="min-w-0 space-y-4">
      <AccuracyControls selection={selection} />
      <MethodologyLink section="accuracy" />
      <MatchFeedBoundary
        key={accuracyHref(selection)}
        title="Не удалось загрузить точность модели"
      >
        <Suspense
          fallback={
            <Skeleton
              role="status"
              aria-label="Загрузка точности модели"
              className="h-42 rounded-lg"
            />
          }
        >
          <AccuracyValues selection={selection} />
        </Suspense>
      </MatchFeedBoundary>
    </div>
  );
}
