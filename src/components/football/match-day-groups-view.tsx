'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import {
  competitionConfig,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import {
  filterFavoriteMatches,
  isFavoriteMatch,
  useFavoriteMatchFilter,
  type MatchTeamIds,
} from '@/lib/football/favorite-matches';
import { useFavoriteTeams } from '@/lib/football/favorite-teams';

import {
  FavoriteMatchEmptyState,
  FavoriteMatchFilter,
} from './favorite-match-filter';
import type { MatchRowProps } from './match-row';
import { MatchDaySummary } from './match-day-summary';
import { PredictionLegend } from './prediction-legend';
import { TeamLogo } from './team-logo';

export type MatchDayGroup = {
  code: SiteCompetitionCode;
  emblem: string | null;
  matches: readonly (MatchTeamIds &
    Pick<MatchRowProps, 'id' | 'status' | 'prediction'> & { content: ReactNode })[];
};

export function MatchDayGroupsView({
  groups,
  showSummary = false,
  empty,
}: {
  groups: readonly MatchDayGroup[];
  showSummary?: boolean;
  empty?: ReactNode;
}) {
  const teamIds = useFavoriteTeams((state) => state.teamIds);
  const onlyFavorites = useFavoriteMatchFilter((state) => state.onlyFavorites);

  const visibleGroups = groups
    .map((group) => ({
      ...group,
      matches: filterFavoriteMatches(group.matches, teamIds, onlyFavorites),
      hasFavorites: group.matches.some((match) => isFavoriteMatch(match, teamIds)),
    }))
    .filter((group) => group.matches.length > 0)
    .sort((a, b) => Number(b.hasFavorites) - Number(a.hasFavorites));
  const visibleMatches = visibleGroups.flatMap((group) => group.matches);

  return (
    <div className="space-y-3">
      <FavoriteMatchFilter />
      {visibleMatches.length === 0 ? (
        onlyFavorites ? (
          <FavoriteMatchEmptyState />
        ) : (
          empty
        )
      ) : (
        <>
          {showSummary && <MatchDaySummary matches={visibleMatches} />}
          {visibleMatches.some((match) => match.prediction) && <PredictionLegend />}
          {visibleGroups.map(({ code, emblem, matches }) => {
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
                      text-body-sm font-semibold hover:bg-muted
                      focus-visible:outline-2 focus-visible:-outline-offset-2
                      focus-visible:outline-ring sm:px-4"
                  >
                    <TeamLogo src={emblem} name={label} size={20} />
                    {label}
                  </Link>
                </h3>
                <ul className="divide-y divide-border">
                  {matches.map((match) => (
                    <li key={match.id}>{match.content}</li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
