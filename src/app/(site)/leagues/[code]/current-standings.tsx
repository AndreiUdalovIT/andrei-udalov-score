import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { StandingsTable } from '@/components/football/standings-table';
import { ZoneBadge } from '@/components/football/zone-badge';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import type { SiteCompetitionCode } from '@/lib/config/competitions';

export async function CurrentStandings({ code }: { code: SiteCompetitionCode }) {
  if (!process.env.DATABASE_URL) {
    return <EmptyState title="Данные таблицы недоступны" />;
  }

  let season;
  let standings;
  try {
    const { getCompetitionSeasons } = await import('@/server/queries/competitions');
    [season] = await getCompetitionSeasons(code);
    if (season !== undefined) {
      const { getCompetitionStandings } = await import('@/server/queries/standings');
      standings = await getCompetitionStandings(code, season);
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error('competition standings could not be loaded');
    return <EmptyState title="Не удалось загрузить турнирную таблицу" />;
  }

  if (season === undefined || standings === undefined) {
    return <EmptyState title="Таблица текущего сезона пока недоступна" />;
  }

  const config = getCompetitionSeasonConfig(code, season);
  const rows = config
    ? standings.filter(({ stage }) => stage === config.mainStage || stage === null)
    : standings;
  if (rows.length === 0) {
    return <EmptyState title="Таблица текущего сезона пока недоступна" />;
  }
  if (rows.every(({ playedGames }) => playedGames === 0)) {
    return <EmptyState title="В таблице пока нет сыгранных матчей" />;
  }

  const tables = Map.groupBy(rows, ({ stage, group }) =>
    JSON.stringify([stage, group]),
  );
  const zones = config?.zones ?? [];
  const seasonLabel = `${season}/${String(season + 1).slice(-2)}`;

  return (
    <div className="min-w-0 space-y-3">
      <p className="text-body-sm text-muted-foreground">Сезон {seasonLabel}</p>
      {Array.from(tables, ([key, tableRows]) => {
        const group = tableRows[0]?.group?.replace(/^GROUP_/, '');
        return (
          <div className="space-y-2" key={key}>
            {group && <h3 className="text-body font-semibold">Группа {group}</h3>}
            <StandingsTable
              rows={tableRows}
              zones={zones}
              caption={
                group ? `Турнирная таблица. Группа ${group}` : 'Турнирная таблица'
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
      {config?.qualificationNote && (
        <p className="text-body-sm text-muted-foreground">
          {config.qualificationNote}
        </p>
      )}
    </div>
  );
}
