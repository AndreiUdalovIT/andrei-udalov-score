'use client';

import { useId, useState } from 'react';

import { LocalTime } from '@/components/common/local-time';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { StoredChampionsLeagueForecast } from '@/lib/model/champions-league/knockout-snapshot';
import type { LeagueTeamForecast } from '@/lib/model/league-forecast-accumulator';
import type { LeagueSimulationResult } from '@/lib/model/league-simulation';
import type { SeasonCalendarFixture } from '@/lib/model/season-calendar-sampler';

import { FavoriteTeamMark } from './favorite-team-mark';
import { MethodologyLink } from './methodology-link';
import { SeasonForecastDataNotes } from './season-forecast-data-notes';
import { TeamLogo } from './team-logo';

type PublishedForecast = LeagueSimulationResult | StoredChampionsLeagueForecast;
type ForecastTeams = Readonly<
  Partial<Record<number, { shortName: string; crest: string | null }>>
>;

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
      <FavoriteTeamMark teamId={teamId} className="self-center" />
    </span>
  );
}

function ForecastProbabilityRanges({
  forecast,
  teamsById,
}: {
  forecast: PublishedForecast;
  teamsById: ForecastTeams;
}) {
  if (!('forecast' in forecast) || !forecast.forecast.unresolvedRankingRuns)
    return null;

  const { teams, unresolvedRankingRuns } = forecast.forecast;
  return (
    <details className="rounded-md border border-border px-3 py-2 text-body-sm">
      <summary className="cursor-pointer font-medium">
        Диапазоны вероятностей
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
                    className="flex flex-wrap justify-between gap-x-3 py-1.5
                      has-[[data-favorite-team]]:bg-primary-soft"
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

function teamMetrics(
  forecast: PublishedForecast,
  selectedZoneKey?: string,
): TeamMetric[] {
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
  metric: TeamMetric;
  format: Intl.NumberFormat;
}) {
  if (metric.value === undefined) return '—';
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
      <ForecastProbabilityRanges forecast={published} teamsById={teamsById} />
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
            </tr>
          </thead>
          <tbody>
            {publishedRows.map((row, index) => (
              <tr
                key={row.teamId}
                className="border-t border-border
                  has-[[data-favorite-team]]:bg-primary-soft"
              >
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
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
