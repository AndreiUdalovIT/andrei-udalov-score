'use client';

import { Star } from 'lucide-react';

import { useAuth } from '@/components/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useFavoriteTeams } from '@/lib/football/favorite-teams';

import { FavoriteTeamButton } from './favorite-team-button';
import { MyTeamCard, MyTeamCardList } from './my-team-card';
import { useSearchIndex } from './search-index-provider';
import { TeamPicker } from './team-picker';
import { useFavoriteTeamCards } from './use-favorite-team-cards';

export function FavoriteTeamsSection() {
  const { username, openAuth } = useAuth();
  const teamIds = useFavoriteTeams((state) => state.teamIds);
  const hydrated = useFavoriteTeams((state) => state.hydrated);
  const syncStatus = useFavoriteTeams((state) => state.syncStatus);
  const refreshAccount = useFavoriteTeams((state) => state.refreshAccount);
  const { load } = useSearchIndex();
  const { loaded, retry } = useFavoriteTeamCards(teamIds, hydrated);

  return (
    <section
      id="favorite-teams"
      aria-label="Мои команды"
      className="@container min-w-0 scroll-mt-20 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-h2 font-semibold">Мои команды</h2>
        <TeamPicker />
      </div>
      {username ? (
        <div
          className="flex flex-wrap items-center gap-2 text-caption
            text-muted-foreground"
        >
          <span role="status">
            {syncStatus === 'error'
              ? 'Не удалось синхронизировать избранное.'
              : syncStatus === 'ready'
                ? 'Избранное синхронизируется между устройствами.'
                : 'Синхронизация избранного…'}
          </span>
          {syncStatus === 'error' && (
            <button
              type="button"
              className="cursor-pointer rounded-sm font-medium text-primary
                hover:underline focus-visible:outline-2 focus-visible:outline-ring"
              onClick={refreshAccount}
            >
              Повторить
            </button>
          )}
        </div>
      ) : (
        <p className="text-caption text-muted-foreground">
          Избранное сохраняется в этом браузере.{' '}
          <button
            type="button"
            onClick={openAuth}
            className="cursor-pointer rounded-sm font-medium text-primary
              hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            Вход в аккаунт
          </button>
        </p>
      )}
      {!hydrated && syncStatus === 'error' ? null : !hydrated ? (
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
      ) : (
        <MyTeamCardList
          label="Избранные команды"
          items={teamIds.map((id) => {
            const entry = loaded[id];
            const name =
              (load.status === 'ready'
                ? load.index.teams.find((team) => team.id === id)?.shortName
                : undefined) ?? `Команда №${id}`;
            return {
              id,
              content: !entry ? (
                <Skeleton
                  role="status"
                  aria-label={`Загрузка команды ${name}`}
                  className="h-64 rounded-lg"
                />
              ) : entry.status === 'ready' ? (
                <MyTeamCard {...entry.card} showFavorite />
              ) : (
                <article
                  className="flex h-full min-h-64 min-w-0 flex-col gap-3 rounded-lg
                    border border-border bg-card p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="min-w-0 truncate font-semibold" title={name}>
                      {name}
                    </h3>
                    <FavoriteTeamButton teamId={id} teamName={name} />
                  </div>
                  <p
                    role={entry.status === 'error' ? 'alert' : undefined}
                    className="text-body-sm text-muted-foreground"
                  >
                    {entry.status === 'error'
                      ? 'Не удалось загрузить данные команды'
                      : 'Данные команды недоступны'}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="mt-auto cursor-pointer"
                    onClick={() => retry(id)}
                  >
                    Повторить
                  </Button>
                </article>
              ),
            };
          })}
        />
      )}
    </section>
  );
}
