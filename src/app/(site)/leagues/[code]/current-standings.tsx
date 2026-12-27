import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { StaleDataBanner } from '@/components/common/stale-data-banner';
import { StandingsTable } from '@/components/football/standings-table';
import { ZoneBadge } from '@/components/football/zone-badge';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import type { SiteCompetitionCode } from '@/lib/config/competitions';
import { rankVenueStats, type StandingsVenue } from '@/lib/football/venue-stats';

const tableCaptions: Record<StandingsVenue, string> = {
  all: 'Турнирная таблица',
  home: 'Домашняя таблица',
  away: 'Гостевая таблица',
};

export async function CurrentStandings({
  code,
  venue,
}: {
  code: SiteCompetitionCode;
  venue: StandingsVenue;
}) {
  if (!process.env.DATABASE_URL) {
    return <ErrorState title="Данные таблицы недоступны" />;
  }

  let season;
  let standings;
  let capturedAt: Date | null = null;
  try {
    const { getCompetitionSeasons } = await import('@/server/queries/competitions');
    [season] = await getCompetitionSeasons(code);
    if (season !== undefined) {
      if (venue === 'all') {
        const { getCompetitionStandings, getOfficialStandingsCapturedAt } =
          await import('@/server/queries/standings');
        [standings, capturedAt] = await Promise.all([
          getCompetitionStandings(code, season),
          getOfficialStandingsCapturedAt(code, season).catch((error: unknown) => {
            unstable_rethrow(error);
            console.error('official standings capture time could not be loaded');
            return null;
          }),
        ]);
      } else {
        const { getCompetitionVenueStats } =
          await import('@/server/queries/venue-stats');
        const stats = await getCompetitionVenueStats(code, season, venue);
        standings = stats
          ? rankVenueStats(stats).map((row) => ({
              ...row,
              stage: null,
              group: null,
            }))
          : [];
      }
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error('competition standings could not be loaded');
    return <ErrorState title="Не удалось загрузить турнирную таблицу" />;
  }

  if (season === undefined || standings === undefined) {
    return <EmptyState title="Таблица текущего сезона пока недоступна" />;
  }

  const config =
    venue === 'all' ? getCompetitionSeasonConfig(code, season) : undefined;
  const rows = config
    ? standings.filter(({ stage }) => stage === config.mainStage || stage === null)
    : standings;
  if (rows.length === 0) {
    return <EmptyState title="Таблица текущего сезона пока недоступна" />;
  }
  if (rows.every(({ playedGames }) => playedGames === 0)) {
    return (
      <EmptyState
        title={
          venue === 'all'
            ? 'В таблице пока нет сыгранных матчей'
            : 'Пока нет завершённых матчей для выбранной таблицы'
        }
      />
    );
  }

  const normalizedRows = rows.map((row) =>
    row.stage === 'GROUP_STAGE' ? row : { ...row, group: null },
  );
  const tables = Map.groupBy(normalizedRows, ({ stage, group }) =>
    JSON.stringify([stage, group]),
  );
  const zones = config?.zones ?? [];
  const seasonLabel = `${season}/${String(season + 1).slice(-2)}`;

  return (
    <div className="min-w-0 space-y-3">
      <p className="text-body-sm text-muted-foreground">Сезон {seasonLabel}</p>
      {capturedAt && (
        <StaleDataBanner
          updatedAt={capturedAt.toISOString()}
          scope={`standings:${code}:${season}`}
          message="Таблица могла устареть."
          timestampLabel="Время снимка"
        />
      )}
      {config?.format === 'league-phase' && (
        <h3 className="text-body font-semibold">{config.mainStageLabel}</h3>
      )}
      {Array.from(tables, ([key, tableRows]) => {
        const group = tableRows[0]?.group?.replace(/^GROUP_/, '');
        return (
          <div className="space-y-2" key={key}>
            {group && <h3 className="text-body font-semibold">Группа {group}</h3>}
            <StandingsTable
              rows={tableRows}
              zones={zones}
              caption={
                group
                  ? `${tableCaptions[venue]}. Группа ${group}`
                  : tableCaptions[venue]
              }
            />
          </div>
        );
      })}
      {zones.length > 0 && (
        <ul aria-label="Зоны турнирной таблицы" className="flex flex-wrap gap-2">
          {zones.map(({ from, to, zone, label }) => (
            <li key={from}>
              <ZoneBadge
                zone={zone}
                label={`${from === to ? from : `${from}–${to}`} · ${label}`}
              />
            </li>
          ))}
        </ul>
      )}
      {venue !== 'all' && (
        <p className="text-body-sm text-muted-foreground">
          Расчёт по завершённым матчам с известным счётом за 90 минут. Места
          определяются по очкам, разнице мячей и забитым голам. При полном равенстве
          команды делят место.
        </p>
      )}
      {config?.qualificationNote && (
        <p className="text-body-sm text-muted-foreground">
          {config.qualificationNote}
        </p>
      )}
    </div>
  );
}
