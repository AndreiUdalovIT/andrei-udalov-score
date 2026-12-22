'use client';

import { useState } from 'react';

import {
  SegmentedControl,
  type SegmentOption,
} from '@/components/common/segmented-control';
import { FavoriteTeamMark } from '@/components/football/favorite-team-mark';
import { MatchFormList } from '@/components/football/match-form-list';
import { TeamLogo } from '@/components/football/team-logo';
import type { StandingsVenue } from '@/lib/football/venue-stats';
import type { MatchFormGame, MatchFormHistory } from '@/server/queries/matches';

const venueOptions: readonly SegmentOption<StandingsVenue>[] = [
  { value: 'all', label: 'Все' },
  { value: 'home', label: 'Дома' },
  { value: 'away', label: 'В гостях' },
];

type TeamForm = {
  id: number;
  name: string;
  crest: string | null;
  history: MatchFormHistory;
};

export function MatchFormPanel({
  competition,
  home,
  away,
}: {
  competition: string;
  home: TeamForm;
  away: TeamForm;
}) {
  const [venue, setVenue] = useState<StandingsVenue>('all');

  return (
    <section
      aria-labelledby="team-form-title"
      className="space-y-4 rounded-lg border border-border bg-card p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="team-form-title" className="text-h2">
          Форма команд
        </h2>
        <SegmentedControl
          label="Форма по месту игры"
          options={venueOptions}
          value={venue}
          onChange={setVenue}
        />
      </div>
      <p className="text-caption text-muted-foreground">
        Матчи турнира {competition} перед этой встречей. Счёт за 90 минут, голы
        команды указаны первыми.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <TeamFormList
          id={home.id}
          name={home.name}
          crest={home.crest}
          games={home.history[venue]}
        />
        <TeamFormList
          id={away.id}
          name={away.name}
          crest={away.crest}
          games={away.history[venue]}
        />
      </div>
    </section>
  );
}

function TeamFormList({
  id,
  name,
  crest,
  games,
}: Pick<TeamForm, 'id' | 'name' | 'crest'> & {
  games: readonly MatchFormGame[];
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-border">
      <h3
        className="flex items-center gap-2 border-b border-border p-3 text-h3
          has-[[data-favorite-team]]:bg-primary-soft"
      >
        <TeamLogo src={crest} name={name} size={24} />
        <span className="min-w-0 wrap-anywhere">{name}</span>
        <FavoriteTeamMark teamId={id} />
      </h3>
      <MatchFormList games={games} />
    </div>
  );
}
