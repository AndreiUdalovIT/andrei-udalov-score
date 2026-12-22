import type { ReactNode } from 'react';

import { siteCompetitionCodes } from '@/lib/config/competitions';
import type { getMatchFeed } from '@/server/queries/matches';

import { MatchDayGroupsView, type MatchDayGroup } from './match-day-groups-view';
import { createMatchListEntry } from './match-list-entry';

export function MatchDayGroups({
  matches,
  showSummary,
  empty,
}: {
  matches: readonly Awaited<ReturnType<typeof getMatchFeed>>[number][];
  showSummary?: boolean;
  empty?: ReactNode;
}) {
  const groups = siteCompetitionCodes.flatMap((code): MatchDayGroup[] => {
    const group = matches.filter((match) => match.competition.code === code);
    const competition = group[0]?.competition;
    if (!competition) return [];

    return [
      {
        code,
        emblem: competition.emblem,
        matches: group.map((match) => createMatchListEntry(match)),
      },
    ];
  });

  return (
    <MatchDayGroupsView groups={groups} showSummary={showSummary} empty={empty} />
  );
}
