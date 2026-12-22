'use client';

import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useFavoriteMatchFilter } from '@/lib/football/favorite-matches';
import { useFavoriteTeams } from '@/lib/football/favorite-teams';

export function FavoriteMatchFilter() {
  const hydrated = useFavoriteTeams((state) => state.hydrated);
  const onlyFavorites = useFavoriteMatchFilter((state) => state.onlyFavorites);
  const setOnlyFavorites = useFavoriteMatchFilter((state) => state.setOnlyFavorites);

  return (
    <label
      className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-body-sm
        font-medium"
    >
      <Switch
        size="sm"
        aria-label="Только мои команды"
        checked={onlyFavorites}
        onCheckedChange={setOnlyFavorites}
        disabled={!hydrated}
        className="cursor-pointer"
      />
      Только мои команды
    </label>
  );
}

export function FavoriteMatchEmptyState({
  hint = 'Измените дату или отключите фильтр.',
}: {
  hint?: string;
}) {
  const hasFavorites = useFavoriteTeams((state) => state.teamIds.length > 0);
  const setOnlyFavorites = useFavoriteMatchFilter((state) => state.setOnlyFavorites);

  return (
    <EmptyState
      variant="dashed"
      title={
        hasFavorites
          ? 'Матчей избранных команд нет'
          : 'У вас пока нет избранных команд'
      }
      text={
        hasFavorites
          ? hint
          : 'Добавьте любимые команды на главной или в профиле клуба.'
      }
      actions={
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() => setOnlyFavorites(false)}
        >
          Показать все матчи
        </Button>
      }
    />
  );
}
