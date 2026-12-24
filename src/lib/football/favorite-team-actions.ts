'use client';

import { toast } from 'sonner';

import { favoriteRestorePosition, useFavoriteTeams } from './favorite-teams';

export function toggleFavoriteTeam(teamId: number, teamName: string) {
  const { hydrated, teamIds, addTeam, removeTeam, scopeVersion } =
    useFavoriteTeams.getState();
  if (!hydrated) return;

  const toastId = `favorite-team-${teamId}`;
  if (!teamIds.includes(teamId)) {
    addTeam(teamId);
    toast.dismiss(toastId);
    return;
  }

  const position = removeTeam(teamId);
  if (position === null) return;

  toast(`«${teamName}» убран из избранного`, {
    id: toastId,
    duration: 5000,
    action: {
      label: 'Вернуть',
      onClick: () => {
        const current = useFavoriteTeams.getState();
        if (current.scopeVersion !== scopeVersion) return;
        current.addTeam(
          teamId,
          favoriteRestorePosition(teamIds, position, current.teamIds),
        );
      },
    },
  });
}
