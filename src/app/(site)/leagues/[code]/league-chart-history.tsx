import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import {
  competitionConfig,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';

import { LeagueChartControls } from './league-chart-controls';
import {
  selectChartTeams,
  type ChartQuery,
  type ChartSelection,
} from './league-chart-selection';
import { LeagueTrendChart, type LeagueTrendSeries } from './league-trend-chart';

const snapshotTime = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'UTC',
});

async function loadChartHistory(code: SiteCompetitionCode, query: ChartQuery) {
  const { getCompetitionSeasons } = await import('@/server/queries/competitions');
  const seasons = (await getCompetitionSeasons(code)).filter((year) =>
    getCompetitionSeasonConfig(code, year),
  );
  const currentSeason = seasons[0];
  if (currentSeason === undefined) return null;

  const season =
    seasons.find((year) => String(year) === query.season) ?? currentSeason;
  const source: ChartSelection['source'] =
    query.source === 'reconstructed' || query.source === 'official'
      ? query.source
      : season === currentSeason
        ? 'official'
        : 'reconstructed';

  const [{ getCompetitionStandingsHistory }, { getCompetitionTeams }] =
    await Promise.all([
      import('@/server/queries/standings-history'),
      import('@/server/queries/teams'),
    ]);
  const [history, participants] = await Promise.all([
    getCompetitionStandingsHistory(code, season, source),
    getCompetitionTeams(code, season),
  ]);
  const teams = participants.map(({ id, name, shortName }) => ({
    id,
    name: shortName || name,
  }));
  const teamIds = selectChartTeams(query.teams, teams);
  return { seasons, teams, history, selection: { season, source, teamIds } };
}

export async function LeagueChartHistory({
  code,
  query,
}: {
  code: SiteCompetitionCode;
  query: ChartQuery;
}) {
  if (!process.env.DATABASE_URL) {
    return <EmptyState title="История таблицы недоступна" />;
  }

  let data;
  try {
    data = await loadChartHistory(code, query);
  } catch (error) {
    unstable_rethrow(error);
    console.error('league chart history could not be loaded');
    return <EmptyState title="Не удалось загрузить историю таблицы" />;
  }
  if (!data) return <EmptyState title="История сезонов лиги пока недоступна" />;

  const {
    selection,
    seasons,
    teams,
    history: { coverage, snapshots },
  } = data;
  const availableRounds = new Set(coverage?.availableMatchdays);
  const snapshotsByRound = new Map(
    snapshots.flatMap((snapshot) =>
      snapshot.matchday !== null && availableRounds.has(snapshot.matchday)
        ? [[snapshot.matchday, snapshot] as const]
        : [],
    ),
  );
  const rounds = Array.from(
    { length: coverage?.throughMatchday ?? 0 },
    (_, index) => index + 1,
  );
  const series: LeagueTrendSeries[] = selection.teamIds.flatMap((id) => {
    const team = teams.find((team) => team.id === id);
    if (!team) return [];
    return [
      {
        team,
        rounds: rounds.map((round) => {
          const snapshot = snapshotsByRound.get(round);
          const row = snapshot?.rows.find(({ teamId }) => teamId === id);
          return snapshot && row
            ? {
                position: row.position,
                points: row.points,
                playedGames: row.playedGames,
                won: row.won,
                draw: row.draw,
                lost: row.lost,
                goalsFor: row.goalsFor,
                goalsAgainst: row.goalsAgainst,
                capturedAt: snapshot.capturedAt.toISOString(),
              }
            : null;
        }),
      },
    ];
  });

  return (
    <div className="min-w-0 space-y-3">
      <LeagueChartControls
        slug={competitionConfig[code].slug}
        seasons={seasons}
        teams={teams}
        selection={selection}
      />
      {selection.source === 'reconstructed' && (
        <p className="text-body-sm text-muted-foreground">
          В расчётной истории API очки показаны до вычета штрафов.
        </p>
      )}
      {rounds.length > 0 && (
        <p className="text-body-sm text-muted-foreground">
          Снимки доступны для {availableRounds.size} из {rounds.length} туров в
          сохранённом диапазоне.
        </p>
      )}
      {availableRounds.size === 0 ? (
        <EmptyState title="Для этого источника пока нет снимков по турам" />
      ) : series.length === 0 ? (
        <EmptyState title="Выбери до четырёх команд для сравнения" />
      ) : (
        <>
          <LeagueTrendChart series={series} teamCount={teams.length} />
          {series.map(({ team, rounds }) => (
            <details
              key={team.id}
              className="min-w-0 rounded-lg border border-border bg-card"
            >
              <summary
                className="cursor-pointer px-3 py-2 text-body-sm font-semibold"
              >
                {team.name}
              </summary>
              <div
                role="region"
                aria-label={`История таблицы: ${team.name}`}
                tabIndex={0}
                className="max-w-full overflow-x-auto overscroll-x-contain border-t
                  border-border focus-visible:outline-2 focus-visible:outline-ring"
              >
                <table className="w-full min-w-max text-body-sm tabular-nums">
                  <caption className="sr-only">
                    Данные по турам — {team.name}
                  </caption>
                  <thead className="text-muted-foreground">
                    <tr>
                      {['Тур', 'Место', 'Очки', 'ЗМ', 'ПМ', 'Снимок, UTC'].map(
                        (title) => (
                          <th
                            key={title}
                            scope="col"
                            className="px-2 py-2 text-center font-medium"
                          >
                            {title}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {rounds.map((row, index) => {
                      const round = index + 1;
                      return (
                        <tr key={round} className="border-t border-border">
                          <th
                            scope="row"
                            className="px-2 py-2 text-center font-medium"
                          >
                            {round}
                          </th>
                          {row ? (
                            <>
                              <td className="px-2 text-center">{row.position}</td>
                              <td className="px-2 text-center">{row.points}</td>
                              <td className="px-2 text-center">{row.goalsFor}</td>
                              <td className="px-2 text-center">
                                {row.goalsAgainst}
                              </td>
                              <td
                                className="px-2 text-center whitespace-nowrap
                                  text-muted-foreground"
                              >
                                <time dateTime={row.capturedAt}>
                                  {snapshotTime.format(new Date(row.capturedAt))}
                                </time>
                              </td>
                            </>
                          ) : (
                            <td
                              colSpan={5}
                              className="px-2 text-center text-muted-foreground"
                            >
                              Нет данных
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          ))}
        </>
      )}
    </div>
  );
}
