'use client';

import type { ReactNode } from 'react';

import {
  filterFavoriteMatches,
  useFavoriteMatchFilter,
} from '@/lib/football/favorite-matches';
import { useFavoriteTeams } from '@/lib/football/favorite-teams';
import { cn } from '@/lib/utils';
import { plural } from '@/lib/utils/plural';

import {
  FavoriteMatchEmptyState,
  FavoriteMatchFilter,
} from './favorite-match-filter';
import type { MatchListEntry } from './match-list-entry';
import { PredictionLegend } from './prediction-legend';

const matchForms = ['матч', 'матча', 'матчей'] as const;

export type MatchDateGroup = {
  day: string;
  label: string;
  relativeLabel?: string;
  matches: readonly MatchListEntry[];
};

export function MatchDateGroups({
  groups,
  empty,
  favoriteEmptyHint,
  showCounts = false,
}: {
  groups: readonly MatchDateGroup[];
  empty: ReactNode;
  favoriteEmptyHint: string;
  showCounts?: boolean;
}) {
  const teamIds = useFavoriteTeams((state) => state.teamIds);
  const onlyFavorites = useFavoriteMatchFilter((state) => state.onlyFavorites);
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      matches: filterFavoriteMatches(group.matches, teamIds, onlyFavorites),
    }))
    .filter(({ matches }) => matches.length > 0);
  const visibleMatches = visibleGroups.flatMap(({ matches }) => matches);
  const predictionCount = visibleMatches.filter(
    ({ prediction }) => prediction,
  ).length;

  return (
    <div className="space-y-3">
      <FavoriteMatchFilter />
      {visibleMatches.length === 0 ? (
        onlyFavorites ? (
          <FavoriteMatchEmptyState hint={favoriteEmptyHint} />
        ) : (
          empty
        )
      ) : (
        <>
          {showCounts && (
            <p className="text-body-sm text-muted-foreground">
              {visibleMatches.length} {plural(visibleMatches.length, matchForms)} · с
              прогнозом: {predictionCount}
            </p>
          )}
          {predictionCount > 0 && <PredictionLegend />}
          {visibleGroups.map(({ day, label, relativeLabel, matches }) => {
            const headingId = `${showCounts ? 'upcoming' : 'league'}-day-${day}`;
            return (
              <section
                key={day}
                aria-labelledby={headingId}
                className="overflow-hidden rounded-lg border border-border bg-card"
              >
                <h3
                  id={headingId}
                  className={cn(
                    `border-b border-border px-3 py-2 text-body-sm font-semibold
                      sm:px-4`,
                    showCounts && 'flex flex-wrap items-baseline gap-x-2 gap-y-1',
                  )}
                >
                  {relativeLabel}
                  <time dateTime={day} className="capitalize">
                    {label}
                  </time>
                  {showCounts && (
                    <span className="text-caption font-normal text-muted-foreground">
                      {matches.length} {plural(matches.length, matchForms)}
                    </span>
                  )}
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
