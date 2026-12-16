import { LocalTime } from '@/components/common/local-time';
import { MatchRow } from '@/components/football/match-row';
import { PredictionLegend } from '@/components/football/prediction-legend';
import { competitionConfig, siteCompetitionCodes } from '@/lib/config/competitions';
import type { getTeamMatchFeed } from '@/server/queries/matches';

const matchDateOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
} as const satisfies Intl.DateTimeFormatOptions;

export function TeamFixtureList({
  fixtures,
  showCompetition = true,
}: {
  fixtures: Awaited<ReturnType<typeof getTeamMatchFeed>>;
  showCompetition?: boolean;
}) {
  return (
    <>
      {fixtures.some(({ prediction }) => prediction) && <PredictionLegend />}
      <ul
        className="divide-y divide-border overflow-hidden rounded-lg border
          border-border bg-card"
      >
        {fixtures.map((match) => {
          const kickoff = match.utcDate.toISOString();
          const code = siteCompetitionCodes.find(
            (value) => value === match.competition.code,
          );
          const label = code
            ? competitionConfig[code].label
            : match.competition.name;
          return (
            <li key={match.id}>
              <div
                className="flex flex-wrap items-baseline gap-x-2 px-3 pt-2
                  text-caption text-muted-foreground sm:px-4"
              >
                <LocalTime
                  value={kickoff}
                  options={matchDateOptions}
                  className="capitalize"
                />
                {showCompetition && (
                  <span>
                    <span aria-hidden="true">· </span>
                    {label}
                  </span>
                )}
              </div>
              <MatchRow
                id={match.id}
                status={match.status}
                kickoff={kickoff}
                homeTeam={match.homeTeam}
                awayTeam={match.awayTeam}
                homeGoals={match.homeGoals}
                awayGoals={match.awayGoals}
                prediction={match.prediction}
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}
