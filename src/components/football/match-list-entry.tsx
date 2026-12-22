import type { ReactNode } from 'react';

import type { MatchTeamIds } from '@/lib/football/favorite-matches';
import type { getMatchFeed } from '@/server/queries/matches';

import { MatchRow, type MatchRowProps } from './match-row';

export type MatchListEntry = MatchTeamIds &
  Pick<MatchRowProps, 'id' | 'status' | 'prediction'> & { content: ReactNode };

/** Keep the match row server-rendered and pass only its filter metadata to the client. */
export function createMatchListEntry(
  match: Awaited<ReturnType<typeof getMatchFeed>>[number],
  statusNote?: ReactNode,
): MatchListEntry {
  return {
    id: match.id,
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId,
    status: match.status,
    prediction: match.prediction,
    content: (
      <MatchRow
        id={match.id}
        status={match.status}
        kickoff={match.utcDate.toISOString()}
        homeTeam={match.homeTeam}
        awayTeam={match.awayTeam}
        homeGoals={match.homeGoals}
        awayGoals={match.awayGoals}
        statusNote={statusNote}
        prediction={match.prediction}
      />
    ),
  };
}
