import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import {
  competitionConfig,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import { buildStandingsTrendSeries } from '@/lib/football/standings-trend';

import { LeagueChartControls } from './league-chart-controls';
import {
  selectChartTeams,
  standingsHistorySourceLabels,
  type ChartQuery,
} from './league-chart-selection';
import { LeagueTrendChart } from './league-trend-chart';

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

  const [{ getCompetitionStandingsHistory }, { getCompetitionTeams }] =
    await Promise.all([
      import('@/server/queries/standings-history'),
      import('@/server/queries/teams'),
    ]);
  const [history, participants] = await Promise.all([
    getCompetitionStandingsHistory(code, season),
    getCompetitionTeams(code, season),
  ]);
  const teams = participants.map(({ id, name, shortName }) => ({
    id,
    name: shortName || name,
  }));
  const teamIds = selectChartTeams(query.teams, teams);
  return { seasons, teams, history, selection: { season, teamIds } };
}

export async function LeagueChartHistory({
  code,
  query,
}: {
  code: SiteCompetitionCode;
  query: ChartQuery;
}) {
  if (!process.env.DATABASE_URL) {
    return <ErrorState title="История таблицы недоступна" />;
  }

  let data;
  try {
    data = await loadChartHistory(code, query);
  } catch (error) {
    unstable_rethrow(error);
    console.error('league chart history could not be loaded');
    return <ErrorState title="Не удалось загрузить историю таблицы" />;
  }
  if (!data) return <EmptyState title="История сезонов лиги пока недоступна" />;

  const { selection, seasons, teams, history } = data;
  const availableRoundCount = new Set(history.coverage?.availableMatchdays).size;
  const throughMatchday = history.coverage?.throughMatchday ?? 0;
  const selectedTeams = selection.teamIds.flatMap((id) => {
    const team = teams.find((team) => team.id === id);
    return team ? [team] : [];
  });
  const series = buildStandingsTrendSeries(history, selectedTeams);

  return (
    <div className="min-w-0 space-y-3">
      <LeagueChartControls
        slug={competitionConfig[code].slug}
        seasons={seasons}
        teams={teams}
        selection={selection}
      />

      {throughMatchday > 0 && (
        <p className="text-body-sm text-muted-foreground">
          Снимки доступны для {availableRoundCount} из {throughMatchday} туров в
          сохранённом диапазоне.
        </p>
      )}
      {availableRoundCount === 0 ? (
        <EmptyState title="Для этого сезона пока нет снимков по турам" />
      ) : series.length === 0 ? (
        <EmptyState title="Выбери до четырёх команд для сравнения" />
      ) : (
        <>
          <LeagueTrendChart
            series={series}
            teamCount={teams.length}
            gaps={history.coverage?.gaps}
          />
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
                                <span className="block text-caption">
                                  {standingsHistorySourceLabels[row.source]}
                                </span>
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
