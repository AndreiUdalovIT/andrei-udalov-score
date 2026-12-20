import Link from 'next/link';

import { MatchRow } from '@/components/football/match-row';
import { PredictionLegend } from '@/components/football/prediction-legend';
import { TeamLogo } from '@/components/football/team-logo';
import { competitionConfig, siteCompetitionCodes } from '@/lib/config/competitions';
import type { getMatchFeed } from '@/server/queries/matches';

export function MatchDayGroups({
  matches,
}: {
  matches: readonly Awaited<ReturnType<typeof getMatchFeed>>[number][];
}) {
  return (
    <div className="space-y-3">
      {matches.some((match) => match.prediction) && <PredictionLegend />}
      {siteCompetitionCodes.map((code) => {
        const group = matches.filter((match) => match.competition.code === code);
        const competition = group[0]?.competition;
        if (!competition) return null;
        const { slug, label } = competitionConfig[code];

        return (
          <section
            key={code}
            aria-label={label}
            className="rounded-lg border border-border bg-card"
          >
            <h3 className="border-b border-border">
              <Link
                href={`/leagues/${slug}`}
                className="flex min-h-11 items-center gap-2 rounded-t-lg px-3
                  text-body-sm font-semibold hover:bg-muted focus-visible:outline-2
                  focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-4"
              >
                <TeamLogo src={competition.emblem} name={label} size={20} />
                {label}
              </Link>
            </h3>
            <ul className="divide-y divide-border">
              {group.map((match) => (
                <li key={match.id}>
                  <MatchRow
                    id={match.id}
                    status={match.status}
                    kickoff={match.utcDate.toISOString()}
                    homeTeam={match.homeTeam}
                    awayTeam={match.awayTeam}
                    homeGoals={match.homeGoals}
                    awayGoals={match.awayGoals}
                    prediction={match.prediction}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
