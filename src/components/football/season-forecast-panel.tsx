'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { LocalTime } from '@/components/common/local-time';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ChampionsLeagueForecastResult } from '@/lib/model/champions-league/forecast';
import type { StoredChampionsLeagueForecast } from '@/lib/model/champions-league/knockout-snapshot';
import type { LeagueTeamForecast } from '@/lib/model/league-forecast-accumulator';
import type { LeagueSimulationResult } from '@/lib/model/league-simulation';
import type { SeasonCalendarFixture } from '@/lib/model/season-calendar-sampler';
import type { RandomSeed } from '@/lib/model/seeded-random';
import {
  runSeasonForecastInWorker,
  type SeasonForecastProgress,
} from '@/lib/workers/run-season-forecast';
import type { SeasonForecastWorkerRequest } from '@/lib/workers/season-forecast-api';

import { MethodologyLink } from './methodology-link';
import { SeasonForecastDataNotes } from './season-forecast-data-notes';
import { TeamLogo } from './team-logo';

type Forecast = LeagueSimulationResult | ChampionsLeagueForecastResult;
type PublishedForecast = LeagueSimulationResult | StoredChampionsLeagueForecast;
type ForecastTeams = Readonly<
  Partial<Record<number, { shortName: string; crest: string | null }>>
>;
type Calculation =
  | { status: 'idle' }
  | { status: 'running'; progress: SeasonForecastProgress }
  | { status: 'complete'; forecast: Forecast }
  | { status: 'cancelled' | 'unavailable' | 'error' };

const pointsFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const chanceFormat = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 1,
});

const rangeFormat = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 2,
});

type ForecastZone = LeagueTeamForecast['zones'][number];

function zoneKey({ from, to, zone }: ForecastZone) {
  return `zone-${from}-${to}-${zone}`;
}

function zoneLabel({ label, from, to }: ForecastZone) {
  const positions = from === to ? `${from}-е место` : `места ${from}–${to}`;
  return `${label} · ${positions}`;
}

function ForecastClub({
  teamId,
  teamsById,
  label,
}: {
  teamId: number;
  teamsById: ForecastTeams;
  label?: string;
}) {
  const team = teamsById[teamId];
  const name = team?.shortName ?? `Клуб ${teamId}`;

  return (
    <span className="inline-flex max-w-full items-baseline gap-2">
      <TeamLogo src={team?.crest} name={name} size={20} className="self-center" />
      <span className="min-w-0 wrap-anywhere">
        {label ? `${name} · ${label}` : name}
      </span>
    </span>
  );
}

function ForecastProbabilityRanges({
  forecast,
  source,
  teamsById,
}: {
  forecast: Forecast;
  source: 'опубликовано' | 'пересчитано';
  teamsById: ForecastTeams;
}) {
  if (!('forecast' in forecast) || !forecast.forecast.unresolvedRankingRuns)
    return null;

  const { teams, unresolvedRankingRuns } = forecast.forecast;
  return (
    <details className="rounded-md border border-border px-3 py-2 text-body-sm">
      <summary className="cursor-pointer font-medium">
        Диапазоны вероятностей · {source}
      </summary>
      <p className="mt-2 text-muted-foreground">
        Порядок команд остался неопределённым в{' '}
        {unresolvedRankingRuns.toLocaleString('ru-RU')} из{' '}
        {forecast.forecast.runs.toLocaleString('ru-RU')} прогонов. Нижняя граница
        учитывает определившиеся исходы, верхняя включает возможные.
      </p>
      <ul className="mt-2 divide-y divide-border">
        {teams.flatMap(({ teamId, positionDistribution, zones }) =>
          [
            ...positionDistribution.map((entry) => ({
              ...entry,
              key: 'position-' + entry.position,
              label: entry.position + '-е место',
            })),
            ...zones.map((entry) => ({
              ...entry,
              key: zoneKey(entry),
            })),
          ].flatMap(({ key, label, probability, upperBound }) =>
            upperBound === undefined
              ? []
              : [
                  <li
                    key={teamId + ':' + key}
                    className="flex flex-wrap justify-between gap-x-3 py-1.5"
                  >
                    <ForecastClub
                      teamId={teamId}
                      teamsById={teamsById}
                      label={label}
                    />
                    <span className="whitespace-nowrap tabular-nums">
                      {rangeFormat.format(probability)}–
                      {rangeFormat.format(upperBound.probability)}
                    </span>
                  </li>,
                ],
          ),
        )}
      </ul>
    </details>
  );
}

type TeamMetric = {
  teamId: number;
  value: number | undefined;
  pointsInterval?: LeagueTeamForecast['pointsInterval80'];
  probabilityUpperBound?: number;
};

function teamMetrics(forecast: Forecast, selectedZoneKey?: string): TeamMetric[] {
  if (!('forecast' in forecast)) {
    return forecast.teams.map(({ teamId, events }) => ({
      teamId,
      value: events.champion.probability,
    }));
  }

  return forecast.forecast.teams.map(
    ({ teamId, expectedPoints, pointsInterval80, zones }) => {
      if (selectedZoneKey === undefined) {
        return { teamId, value: expectedPoints, pointsInterval: pointsInterval80 };
      }

      const zone = zones.find((entry) => zoneKey(entry) === selectedZoneKey);
      return {
        teamId,
        value: zone?.probability,
        probabilityUpperBound: zone?.upperBound?.probability,
      };
    },
  );
}

function ForecastMetric({
  metric,
  format,
}: {
  metric: TeamMetric | undefined;
  format: Intl.NumberFormat;
}) {
  if (metric?.value === undefined) return '—';
  if (
    metric.probabilityUpperBound !== undefined &&
    metric.probabilityUpperBound > metric.value
  ) {
    return rangeFormat.formatRange(metric.value, metric.probabilityUpperBound);
  }
  const value = format.format(metric.value);
  if (!metric.pointsInterval) return value;
  const lower = format.format(metric.pointsInterval.lower);
  const upper = format.format(metric.pointsInterval.upper);

  return (
    <>
      {value}
      <span className="block text-caption whitespace-nowrap text-muted-foreground">
        <span className="sr-only">{`. Диапазон очков от ${lower} до ${upper}.`}</span>
        <span aria-hidden="true">
          {lower}–{upper}
        </span>
      </span>
    </>
  );
}

function limitedVenueHistory(fixtures: readonly SeasonCalendarFixture[]) {
  const home = new Set<number>();
  const away = new Set<number>();
  for (const fixture of fixtures) {
    if (fixture.kind !== 'forecast') continue;
    if (fixture.homeLowData) home.add(fixture.homeTeamId);
    if (fixture.awayLowData) away.add(fixture.awayTeamId);
  }
  return { home, away };
}

function VenueHistoryNote({ home, away }: { home: boolean; away: boolean }) {
  if (!home && !away) return null;
  const venue = home && away ? 'дома и в гостях' : home ? 'дома' : 'в гостях';
  return (
    <span className="block text-caption font-normal text-muted-foreground">
      Мало данных {venue}
    </span>
  );
}

export function SeasonForecastPanel({
  published,
  teamsById,
}: {
  published: PublishedForecast;
  teamsById: ForecastTeams;
}) {
  const { dataCutoffMs, runs, fixtures } = published.inputSnapshot;
  const limitedHistory = limitedVenueHistory(fixtures);
  const metricNoteId = useId();
  const [selectedMetric, setSelectedMetric] = useState('points');
  const activeRun = useRef<AbortController | null>(null);
  const [calculation, setCalculation] = useState<Calculation>({ status: 'idle' });

  useEffect(
    () => () => {
      const controller = activeRun.current;
      activeRun.current = null;
      controller?.abort();
    },
    [],
  );

  async function recalculate() {
    if (activeRun.current !== null) return;
    const controller = new AbortController();
    activeRun.current = controller;
    setCalculation({
      status: 'running',
      progress: { completedRuns: 0, totalRuns: runs },
    });

    try {
      const words = globalThis.crypto.getRandomValues(new Uint32Array(4));
      const seed: RandomSeed = words.every((word) => word === 0)
        ? [1, 0, 0, 0]
        : [words[0]!, words[1]!, words[2]!, words[3]!];
      let request: SeasonForecastWorkerRequest;
      if ('forecast' in published) {
        request = {
          kind: 'league-table',
          input: { ...published.inputSnapshot, seed },
        };
      } else {
        if (published.knockoutSnapshot === undefined) {
          setCalculation({ status: 'unavailable' });
          return;
        }
        request = {
          kind: 'champions-league-stages',
          input: {
            ...published.inputSnapshot,
            seed,
            knockoutSnapshot: published.knockoutSnapshot,
          },
        };
      }

      const update = await runSeasonForecastInWorker(request, {
        signal: controller.signal,
        onProgress(progress) {
          if (activeRun.current === controller)
            setCalculation({ status: 'running', progress });
        },
      });
      if (activeRun.current !== controller) return;
      setCalculation(
        update.status === 'complete'
          ? { status: 'complete', forecast: update.result }
          : { status: 'unavailable' },
      );
    } catch {
      if (activeRun.current === controller) setCalculation({ status: 'error' });
    } finally {
      if (activeRun.current === controller) activeRun.current = null;
    }
  }

  function cancel() {
    const controller = activeRun.current;
    activeRun.current = null;
    controller?.abort();
    setCalculation({ status: 'cancelled' });
  }

  const leagueTable = 'forecast' in published;
  const zones = new Map(
    leagueTable
      ? published.forecast.teams.flatMap(({ zones }) =>
          zones.map((zone) => [zoneKey(zone), zone] as const),
        )
      : [],
  );
  const selectedZone = zones.get(selectedMetric);
  const selectedZoneKey = selectedZone && zoneKey(selectedZone);
  const showsPoints = leagueTable && selectedZone === undefined;
  const metric = selectedZone
    ? zoneLabel(selectedZone)
    : showsPoints
      ? 'Ожидаемые очки'
      : 'Шанс на титул';
  const qualificationZone =
    selectedZone && ['ucl', 'uel', 'uecl'].includes(selectedZone.zone);
  const metricNote = showsPoints
    ? 'Диапазон очков рассчитан по центральным 80% результатов симуляции.'
    : leagueTable && qualificationZone
      ? published.forecast.qualificationNote
      : null;
  const format = showsPoints ? pointsFormat : chanceFormat;
  const publishedRows = teamMetrics(published, selectedZoneKey).sort(
    (first, second) => {
      if (first.value === second.value) return first.teamId - second.teamId;
      return (second.value ?? -Infinity) - (first.value ?? -Infinity);
    },
  );
  const local =
    calculation.status === 'complete'
      ? new Map(
          teamMetrics(calculation.forecast, selectedZoneKey).map((metric) => [
            metric.teamId,
            metric,
          ]),
        )
      : null;

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-body-sm text-muted-foreground">
          Данные на{' '}
          <LocalTime
            value={new Date(dataCutoffMs).toISOString()}
            options={{ dateStyle: 'medium', timeStyle: 'short' }}
          />
          {' · '}
          {runs.toLocaleString('ru-RU')} прогонов
        </p>
        <MethodologyLink section="season" />
      </div>
      <SeasonForecastDataNotes
        competitionCode={leagueTable ? published.forecast.competitionCode : 'CL'}
        fixtures={fixtures}
      />
      <div className="flex flex-wrap items-center gap-2">
        {leagueTable || published.knockoutSnapshot !== undefined ? (
          <>
            <Button
              type="button"
              size="lg"
              onClick={recalculate}
              disabled={calculation.status === 'running'}
            >
              Пересчитать
            </Button>
            {calculation.status === 'running' && (
              <Button type="button" size="lg" variant="outline" onClick={cancel}>
                Отменить
              </Button>
            )}
          </>
        ) : (
          <p className="text-body-sm text-muted-foreground">
            Для этого прогноза не сохранились данные плей-офф для пересчёта.
          </p>
        )}
      </div>
      {calculation.status === 'running' && (
        <div className="flex flex-wrap items-center gap-2 text-body-sm">
          <progress
            aria-label="Прогресс пересчёта"
            className="accent-primary"
            value={calculation.progress.completedRuns}
            max={calculation.progress.totalRuns}
          />
          <span>
            {calculation.progress.completedRuns} из {calculation.progress.totalRuns}
          </span>
        </div>
      )}
      {calculation.status === 'cancelled' && (
        <p role="status" className="text-body-sm">
          Пересчёт отменён.
        </p>
      )}
      {calculation.status === 'complete' && (
        <p role="status" className="sr-only">
          Пересчёт завершён.
        </p>
      )}
      {calculation.status === 'unavailable' && (
        <p role="status" className="text-body-sm">
          По этому снимку локальный прогноз недоступен.
        </p>
      )}
      {calculation.status === 'error' && (
        <p role="alert" className="text-body-sm">
          Не удалось пересчитать прогноз.
        </p>
      )}
      <ForecastProbabilityRanges
        forecast={published}
        source="опубликовано"
        teamsById={teamsById}
      />
      {calculation.status === 'complete' && (
        <ForecastProbabilityRanges
          forecast={calculation.forecast}
          source="пересчитано"
          teamsById={teamsById}
        />
      )}
      {zones.size > 0 && (
        <Select
          value={selectedZoneKey ?? 'points'}
          onValueChange={setSelectedMetric}
        >
          <SelectTrigger
            aria-label="Показатель прогноза"
            className="min-h-11 max-w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            position="popper"
            align="start"
            showScrollButtons={false}
            className="max-h-[min(15rem,var(--radix-select-content-available-height))]"
          >
            <SelectItem value="points">Ожидаемые очки</SelectItem>
            {[...zones].map(([key, zone]) => (
              <SelectItem key={key} value={key}>
                {zoneLabel(zone)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {metricNote && (
        <p id={metricNoteId} className="text-caption text-muted-foreground">
          {metricNote}
        </p>
      )}
      <div className="overflow-x-auto">
        <table
          aria-describedby={metricNote ? metricNoteId : undefined}
          className="w-full border-collapse text-body-sm tabular-nums"
        >
          <caption className="pb-2 text-left font-semibold">{metric}</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th
                scope="col"
                aria-label="Номер строки"
                className="w-7 text-center text-caption font-medium sm:w-9"
              >
                №
              </th>
              <th scope="col" className="py-2 pr-4 text-left font-medium">
                Клуб
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Опубликовано
              </th>
              {local !== null && (
                <th scope="col" className="py-2 pl-4 text-right font-medium">
                  Пересчитано
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {publishedRows.map((row, index) => (
              <tr key={row.teamId} className="border-t border-border">
                <td
                  className="py-2 text-center align-baseline text-caption
                    text-muted-foreground lg:text-body-sm"
                >
                  {index + 1}
                </td>
                <th
                  scope="row"
                  className="py-2 pr-4 text-left align-baseline font-medium"
                >
                  <ForecastClub teamId={row.teamId} teamsById={teamsById} />
                  <VenueHistoryNote
                    home={limitedHistory.home.has(row.teamId)}
                    away={limitedHistory.away.has(row.teamId)}
                  />
                </th>
                <td className="py-2 text-right">
                  <ForecastMetric metric={row} format={format} />
                </td>
                {local !== null && (
                  <td className="py-2 pl-4 text-right">
                    <ForecastMetric metric={local.get(row.teamId)} format={format} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
