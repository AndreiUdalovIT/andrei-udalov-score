import { unstable_rethrow } from 'next/navigation';

import { ErrorState } from '@/components/common/error-state';
import { LocalTime } from '@/components/common/local-time';
import { FavoriteTeamMark } from '@/components/football/favorite-team-mark';
import { TeamLogo } from '@/components/football/team-logo';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import { siteCompetitionCodes } from '@/lib/config/competitions';
import type { matches, teams } from '@/server/db/schema';
import {
  getCompetitionStandings,
  getPrematchStandingsSnapshot,
} from '@/server/queries/standings';

type StandingsFixture = Pick<
  typeof matches.$inferSelect,
  'season' | 'homeTeamId' | 'awayTeamId' | 'utcDate'
> & {
  competition: { code: string };
  homeTeam: Pick<typeof teams.$inferSelect, 'crest'> | null;
  awayTeam: Pick<typeof teams.$inferSelect, 'crest'> | null;
};

const snapshotFormat: Intl.DateTimeFormatOptions = {
  dateStyle: 'medium',
  timeStyle: 'short',
};

export async function MatchStandings({
  match,
  homeName,
  awayName,
}: {
  match: StandingsFixture;
  homeName: string;
  awayName: string;
}) {
  const { homeTeamId, awayTeamId, season, utcDate } = match;
  const code = siteCompetitionCodes.find(
    (candidate) => candidate === match.competition.code,
  );
  if (
    !code ||
    homeTeamId === null ||
    awayTeamId === null ||
    homeTeamId === awayTeamId
  ) {
    return null;
  }
  const mainStage = getCompetitionSeasonConfig(code, season)?.mainStage;
  const teamIds = [homeTeamId, awayTeamId] as const;
  const clubs = [
    { teamId: homeTeamId, name: homeName, crest: match.homeTeam?.crest },
    { teamId: awayTeamId, name: awayName, crest: match.awayTeam?.crest },
  ];

  let snapshot;
  let standings;
  try {
    snapshot = await getPrematchStandingsSnapshot(code, season, teamIds, utcDate);
    standings =
      snapshot?.rows ??
      (await getCompetitionStandings(code, season)).filter(
        (row) => !mainStage || row.stage === null || row.stage === mainStage,
      );
  } catch (error) {
    unstable_rethrow(error);
    console.error('match standings could not be loaded');
    return (
      <ErrorState
        title="Не удалось загрузить таблицу команд"
        text="Попробуйте обновить страницу позже."
      />
    );
  }

  const rows = clubs.map((club) => ({
    ...club,
    standings: standings.find((row) => row.teamId === club.teamId),
  }));

  return (
    <section
      aria-labelledby="match-standings-title"
      className="space-y-3 rounded-lg border border-border bg-card p-4 sm:p-6"
    >
      <h2 id="match-standings-title" className="text-h2">
        Команды в таблице
      </h2>
      {rows.every((row) => !row.standings) ? (
        <p className="text-body-sm text-muted-foreground">
          Данных таблицы для этих команд пока нет.
        </p>
      ) : (
        <>
          <p className="text-caption text-muted-foreground">
            {snapshot ? (
              <>
                Официальная таблица до матча ·{' '}
                <LocalTime
                  value={snapshot.capturedAt.toISOString()}
                  options={snapshotFormat}
                />
              </>
            ) : (
              'Последняя сохранённая таблица сезона'
            )}
          </p>
          <table
            aria-labelledby="match-standings-title"
            className="w-full table-fixed border-collapse text-body-sm tabular-nums"
          >
            <thead className="text-right text-caption text-muted-foreground">
              <tr className="border-b border-border">
                <th scope="col" className="w-12 py-2 text-center font-medium">
                  Место
                </th>
                <th scope="col" className="py-2 text-left font-medium">
                  Команда
                </th>
                <th
                  scope="col"
                  className="w-10 py-2 font-medium"
                  aria-label="Матчи"
                  title="Матчи"
                >
                  И
                </th>
                <th scope="col" className="w-12 py-2 text-center font-medium">
                  Очки
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map(({ teamId, name, crest, standings: row }) => (
                <tr
                  key={teamId}
                  className="text-right has-[[data-favorite-team]]:bg-primary-soft"
                >
                  <td className="py-3 text-center text-muted-foreground">
                    {row?.position ?? '—'}
                  </td>
                  <th scope="row" className="py-3 text-left font-medium">
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true" className="shrink-0">
                        <TeamLogo src={crest} name={name} size={20} />
                      </span>
                      <span className="min-w-0 wrap-anywhere">
                        {name}
                        {row?.stage === 'GROUP_STAGE' && row.group && (
                          <span className="block text-caption text-muted-foreground">
                            Группа {row.group.replace(/^GROUP_/, '')}
                          </span>
                        )}
                      </span>
                      <FavoriteTeamMark teamId={teamId} />
                    </span>
                  </th>
                  <td className="py-3">{row?.playedGames ?? '—'}</td>
                  <td className="py-3 text-center font-semibold">
                    {row?.points ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
