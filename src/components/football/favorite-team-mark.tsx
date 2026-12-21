'use client';

import { Star } from 'lucide-react';

import { useFavoriteTeams } from '@/lib/football/favorite-teams';
import { cn } from '@/lib/utils';

export function FavoriteTeamMark({
  teamId,
  favorite = false,
  className,
}: {
  teamId?: number;
  favorite?: boolean;
  className?: string;
}) {
  const saved = useFavoriteTeams(
    ({ teamIds }) => teamId !== undefined && teamIds.includes(teamId),
  );

  if (!favorite && !saved) return null;

  return (
    <span data-favorite-team className={cn('shrink-0 text-primary', className)}>
      <Star aria-hidden="true" className="size-3 fill-current" />
      <span className="sr-only">В избранном</span>
    </span>
  );
}
