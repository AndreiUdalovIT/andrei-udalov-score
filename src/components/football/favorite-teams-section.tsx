'use client';

import { Star } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useFavoriteTeams } from '@/lib/football/favorite-teams';

import { FavoriteTeamButton } from './favorite-team-button';
import { useSearchIndex } from './search-index-provider';
import { TeamLogo } from './team-logo';
import { TeamPicker } from './team-picker';

export function FavoriteTeamsSection() {
  const teamIds = useFavoriteTeams((state) => state.teamIds);
  const hydrated = useFavoriteTeams((state) => state.hydrated);
  const { load, loadIndex } = useSearchIndex();

  useEffect(() => {
    if (hydrated && teamIds.length > 0 && load.status === 'idle') void loadIndex();
  }, [hydrated, teamIds.length, load.status, loadIndex]);

  return (
    <section aria-label="Мои команды" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-h2 font-semibold">Мои команды</h2>
        <TeamPicker />
      </div>
      {!hydrated ||
      (teamIds.length > 0 &&
        (load.status === 'idle' || load.status === 'loading')) ? (
        <Skeleton
          role="status"
          aria-label="Загрузка избранного"
          className="h-20 rounded-lg"
        />
      ) : teamIds.length === 0 ? (
        <div
          className="flex items-center gap-3 rounded-lg border border-border bg-card
            p-4"
        >
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-md
              bg-primary-soft text-primary"
          >
            <Star className="size-4" />
          </span>
          <p className="text-body-sm text-muted-foreground">
            Выберите любимые команды, чтобы следить за их матчами и результатами.
          </p>
        </div>
      ) : load.status === 'error' ? (
        <div
          className="flex flex-wrap items-center gap-3 rounded-lg border
            border-border bg-card p-4"
        >
          <p role="alert" className="flex-1 text-body-sm text-muted-foreground">
            Не удалось загрузить избранные команды
          </p>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={loadIndex}
            className="cursor-pointer"
          >
            Повторить
          </Button>
        </div>
      ) : load.status === 'ready' ? (
        <ul aria-label="Избранные команды" className="flex flex-wrap gap-2">
          {teamIds.map((id) => {
            const team = load.index.teams.find((item) => item.id === id);
            return (
              <li
                key={id}
                className="flex max-w-full min-w-0 items-center rounded-lg border
                  border-border bg-card"
              >
                {team ? (
                  <Link
                    href={`/teams/${id}`}
                    prefetch={false}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-2
                      rounded-l-lg px-3 py-2 text-body font-medium hover:bg-muted"
                  >
                    <TeamLogo src={team.crest} name={team.name} size={24} />
                    <span className="truncate">{team.shortName}</span>
                  </Link>
                ) : (
                  <span
                    className="min-w-0 flex-1 truncate px-3 py-2 text-body-sm
                      text-muted-foreground"
                  >
                    {`Команда №${id}`}
                  </span>
                )}
                <FavoriteTeamButton
                  teamId={id}
                  teamName={team?.shortName ?? `Команда №${id}`}
                  className="rounded-l-none"
                />
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
