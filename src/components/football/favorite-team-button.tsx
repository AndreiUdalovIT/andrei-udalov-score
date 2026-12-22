'use client';

import { Star } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { toggleFavoriteTeam } from '@/lib/football/favorite-team-actions';
import { useFavoriteTeams } from '@/lib/football/favorite-teams';
import { cn } from '@/lib/utils';

export function FavoriteTeamButton({
  teamId,
  teamName,
  className,
}: {
  teamId: number;
  teamName: string;
  className?: string;
}) {
  const favorite = useFavoriteTeams((state) => state.teamIds.includes(teamId));
  const hydrated = useFavoriteTeams((state) => state.hydrated);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-lg"
      aria-label={`Избранное: ${teamName}`}
      aria-pressed={favorite}
      title={favorite ? 'Убрать из избранного' : 'Добавить в избранное'}
      disabled={!hydrated}
      onClick={() => toggleFavoriteTeam(teamId, teamName)}
      className={cn(
        'cursor-pointer hover:text-primary aria-pressed:text-primary',
        className,
      )}
    >
      <Star
        aria-hidden="true"
        className={cn('size-5', favorite && 'fill-current')}
      />
    </Button>
  );
}
