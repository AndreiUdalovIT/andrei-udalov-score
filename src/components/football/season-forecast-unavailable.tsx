import { EmptyState } from '@/components/common/empty-state';
import { StaleDataBanner } from '@/components/common/stale-data-banner';
import { LocalTime } from '@/components/common/local-time';
import type { SiteCompetitionCode } from '@/lib/config/competitions';

import { SeasonForecastDataNotes } from './season-forecast-data-notes';

const stageLabels = new Map([
  ['PLAYOFFS', 'Стыковые матчи'],
  ['LAST_16', '1/8 финала'],
  ['QUARTER_FINALS', '1/4 финала'],
  ['SEMI_FINALS', '1/2 финала'],
]);

const messages = new Map([
  ['official-table', 'Пока нет полного официального снимка таблицы.'],
  ['incomplete-calendar', 'Календарь сезона пока неполный.'],
  [
    'table-result-mismatch',
    'Таблица и зафиксированные результаты матчей пока не сходятся.',
  ],
  [
    'fixture-state',
    'У одного из матчей ещё нет статуса или результата, необходимого для расчёта.',
  ],
  [
    'fixture-rates',
    'Для оценки силы команд в одном из оставшихся матчей пока не хватает данных.',
  ],
  [
    'ranking-unavailable',
    'Не удалось построить итоговую таблицу по правилам сезона.',
  ],
  [
    'ranking-unresolved',
    'Равенство влияет на итоговые места команд. Для разрешения по регламенту пока не хватает данных.',
  ],
  [
    'serie-a-play-off-context-required',
    'Для расчёта нужны сведения об обязательных стыковых матчах Серии А.',
  ],
  [
    'serie-a-play-off-sampling-unavailable',
    'Для обязательного стыкового матча Серии А не удалось построить прогноз.',
  ],
  [
    'incomplete-league-phase',
    'Общий этап ещё не завершён. Расчёт с подтверждёнными парами плей-офф пока недоступен.',
  ],
  [
    'unresolved-seeding',
    'Не хватает данных для посева команд с равными показателями.',
  ],
  [
    'invalid-league-phase',
    'Данные общего этапа пока неполные или противоречат друг другу.',
  ],
  ['missing-match-inputs', 'Для одного из матчей плей-офф пока не хватает данных.'],
  ['unsupported-bracket', 'Расчёт для этого формата плей-офф пока недоступен.'],
  [
    'official-draw-invalid',
    'Данные подтверждённой жеребьёвки Лиги чемпионов указаны с ошибкой.',
  ],
  ['unsupported', 'Расчёт для этого формата сезона пока недоступен.'],
  ['calculation-error', 'Последний расчёт завершился ошибкой.'],
]);

type ForecastFailure = {
  reason: string;
  stage: string | null;
  dataCutoff: Date;
};

function failureMessage({ reason, stage }: ForecastFailure) {
  if (reason === 'official-draw-required') {
    const round = stage && stageLabels.get(stage);
    return round
      ? `Нужны подтверждённые пары для стадии «${round}».`
      : 'Нужны подтверждённые пары плей-офф Лиги чемпионов.';
  }
  return (
    messages.get(reason) ?? 'При последнем расчёте прогноз опубликовать не удалось.'
  );
}

function ForecastFailureDetails({ failure }: { failure: ForecastFailure }) {
  return (
    <>
      {failureMessage(failure)}
      <span className="mt-1 block text-caption">
        Срез последней попытки{' '}
        <LocalTime
          value={failure.dataCutoff.toISOString()}
          options={{ dateStyle: 'medium', timeStyle: 'short' }}
        />
      </span>
    </>
  );
}

// The scheduled full sync publishes season forecasts once a day.
const seasonForecastStaleAfterMs = 24 * 60 * 60 * 1000;

export function SeasonForecastFreshness({
  code,
  season,
  dataCutoff,
  failure,
}: {
  code: SiteCompetitionCode;
  season: number;
  dataCutoff: Date;
  failure: ForecastFailure | null;
}) {
  if (failure) return <SeasonForecastUpdateNotice failure={failure} />;

  return (
    <StaleDataBanner
      updatedAt={dataCutoff.toISOString()}
      scope={`season-forecast:${code}:${season}`}
      message="Прогноз мог устареть."
      timestampLabel="Срез данных"
      staleAfterMs={seasonForecastStaleAfterMs}
    />
  );
}

export function SeasonForecastUpdateNotice({
  failure,
}: {
  failure: ForecastFailure;
}) {
  return (
    <div
      className="space-y-1 rounded-lg border border-border bg-muted px-4 py-3
        text-body-sm"
    >
      <p className="font-medium">Показан предыдущий прогноз</p>
      <p className="text-muted-foreground">
        <ForecastFailureDetails failure={failure} />
      </p>
    </div>
  );
}

export function SeasonForecastUnavailable({
  competitionCode,
  failure,
}: {
  competitionCode: SiteCompetitionCode;
  failure: ForecastFailure | null;
}) {
  return (
    <div className="space-y-3">
      <EmptyState
        title="Опубликованного прогноза на этот сезон пока нет"
        text={failure && <ForecastFailureDetails failure={failure} />}
      />
      <SeasonForecastDataNotes competitionCode={competitionCode} />
    </div>
  );
}
