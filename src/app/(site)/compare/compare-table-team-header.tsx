import { FavoriteTeamMark } from '@/components/football/favorite-team-mark';
import { TeamLogo } from '@/components/football/team-logo';
import {
  competitionConfig,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import { cn } from '@/lib/utils';

import type { CompareTeam } from './compare-selection';

export function CompareTableTeamHeader({
  team,
  context,
  side,
}: {
  team: CompareTeam;
  context: { code: SiteCompetitionCode; season: number } | null;
  side: 'a' | 'b';
}) {
  const first = side === 'a';
  return (
    <th
      scope="col"
      className={cn(
        'px-2 py-3 has-[[data-favorite-team]]:bg-primary-soft sm:px-4',
        first ? 'text-right' : 'text-left',
      )}
    >
      <div
        className={cn('flex flex-wrap items-center gap-1.5', first && 'justify-end')}
      >
        <TeamLogo src={team.crest} name={team.name} size={20} />
        <span
          className={cn(
            'size-2 shrink-0 rounded-sm',
            first ? 'bg-team-a' : 'bg-team-b',
          )}
          aria-hidden="true"
        />
        <span className="min-w-0 wrap-anywhere">{team.shortName}</span>
        <FavoriteTeamMark teamId={team.id} />
      </div>
      <span className="mt-1 block text-caption font-normal text-muted-foreground">
        {context
          ? `${competitionConfig[context.code].label} · ${context.season}/${String(context.season + 1).slice(-2)}`
          : 'Нет данных'}
      </span>
    </th>
  );
}
