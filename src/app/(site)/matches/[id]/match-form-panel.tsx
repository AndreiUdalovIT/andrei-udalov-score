'use client';

import Link from 'next/link';
import { useState } from 'react';

import { LocalTime } from '@/components/common/local-time';
import {
  SegmentedControl,
  type SegmentOption,
} from '@/components/common/segmented-control';
import { ResultBadge } from '@/components/football/result-badge';
import { TeamLogo } from '@/components/football/team-logo';
import type { StandingsVenue } from '@/lib/football/venue-stats';
import type { MatchFormGame, MatchFormHistory } from '@/server/queries/matches';

const venueOptions: readonly SegmentOption<StandingsVenue>[] = [
  { value: 'all', label: 'Все' },
  { value: 'home', label: 'Дома' },
  { value: 'away', label: 'В гостях' },
];
const dateFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };

type TeamForm = { name: string; crest: string | null; history: MatchFormHistory };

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
          name={home.name}
          crest={home.crest}
          games={home.history[venue]}
        />
        <TeamFormList
          name={away.name}
          crest={away.crest}
          games={away.history[venue]}
        />
      </div>
    </section>
  );
}

function TeamFormList({
  name,
  crest,
  games,
}: Pick<TeamForm, 'name' | 'crest'> & {
  games: readonly MatchFormGame[];
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-border">
      <h3 className="flex items-center gap-2 border-b border-border p-3 text-h3">
        <TeamLogo src={crest} name={name} size={24} />
        <span className="min-w-0 wrap-anywhere">{name}</span>
      </h3>
      {games.length === 0 ? (
        <p className="p-3 text-body-sm text-muted-foreground">
          Нет завершённых матчей
        </p>
      ) : (
        <ol className="divide-y divide-border">
          {games.map((game) => (
            <li key={game.id}>
              <Link
                href={`/matches/${game.id}`}
                prefetch={false}
                className="flex min-w-0 items-center gap-2 p-3 hover:bg-muted/50
                  focus-visible:ring-2 focus-visible:ring-ring
                  focus-visible:ring-inset"
              >
                <ResultBadge result={game.result} />
                <TeamLogo
                  src={game.opponent.crest}
                  name={game.opponent.name}
                  size={20}
                />
                <span className="flex min-w-0 flex-1 flex-col wrap-anywhere">
                  <span className="text-body-sm font-medium">
                    {game.opponent.name}
                  </span>
                  <span className="text-caption text-muted-foreground">
                    {game.venue === 'home' ? 'Дома' : 'В гостях'} ·{' '}
                    <LocalTime value={game.kickoff} options={dateFormat} />
                  </span>
                </span>
                <span className="shrink-0 text-body-sm font-semibold tabular-nums">
                  {game.goalsFor} : {game.goalsAgainst}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
