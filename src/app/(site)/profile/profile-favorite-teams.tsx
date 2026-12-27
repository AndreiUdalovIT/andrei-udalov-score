'use client';

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, X } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';

import { useAuth } from '@/components/auth/auth-provider';
import { TeamLogo } from '@/components/football/team-logo';
import { TeamPicker } from '@/components/football/team-picker';
import { useFavoriteTeamCards } from '@/components/football/use-favorite-team-cards';
import { Button } from '@/components/ui/button';
import { toggleFavoriteTeam } from '@/lib/football/favorite-team-actions';
import type { FavoriteTeamCardData } from '@/lib/football/favorite-team-card';
import { useFavoriteTeams } from '@/lib/football/favorite-teams';

function FavoriteRow({
  id,
  name,
  position,
  team,
  sortable,
}: {
  id: number;
  name: string;
  position: number;
  team?: FavoriteTeamCardData['team'];
  sortable: boolean;
}) {
  const {
    attributes,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !sortable });

  const club = (
    <>
      <TeamLogo src={team?.crest} name={name} size={28} />
      <span className="min-w-0 truncate font-medium" title={team?.fullName ?? name}>
        {name}
      </span>
    </>
  );

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-dragging={isDragging}
      className="relative flex min-h-14 items-center gap-2 border-b bg-card px-2
        text-body-sm first:rounded-t-md last:rounded-b-md last:border-b-0
        data-[dragging=true]:z-10 data-[dragging=true]:bg-muted
        data-[dragging=true]:shadow-md sm:px-3"
    >
      {sortable && (
        <Button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          type="button"
          variant="ghost"
          size="icon-lg"
          className="cursor-grab touch-none active:cursor-grabbing"
          aria-label={`Переместить ${name}`}
          aria-roledescription="перемещаемая команда"
        >
          <GripVertical aria-hidden="true" />
        </Button>
      )}
      <span
        aria-hidden="true"
        className="w-6 shrink-0 text-center text-caption text-muted-foreground
          tabular-nums"
      >
        {position}
      </span>
      {team ? (
        <Link
          href={`/teams/${id}`}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-sm
            hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          {club}
        </Link>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-2">{club}</span>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        className="cursor-pointer hover:text-destructive"
        aria-label={`Убрать из избранного: ${name}`}
        onClick={() => toggleFavoriteTeam(id, name)}
      >
        <X aria-hidden="true" />
      </Button>
    </li>
  );
}

export function ProfileFavoriteTeams() {
  const { accountId } = useAuth();
  const favoritesAccount = useFavoriteTeams((state) => state.accountId);
  const teamIds = useFavoriteTeams((state) => state.teamIds);
  const hydrated = useFavoriteTeams((state) => state.hydrated);
  const syncStatus = useFavoriteTeams((state) => state.syncStatus);
  const refreshAccount = useFavoriteTeams((state) => state.refreshAccount);
  const visible = accountId !== null && accountId === favoritesAccount;
  const { loaded } = useFavoriteTeamCards(teamIds, visible && hydrated);
  const dndId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (!visible) return null;

  function team(id: number) {
    const entry = loaded[id];
    return entry?.status === 'ready' ? entry.card.team : undefined;
  }

  function teamName(id: number) {
    return team(id)?.name ?? `Команда №${id}`;
  }

  function moveTeam({ active, over }: DragEndEvent) {
    const current = useFavoriteTeams.getState();
    if (!over || !current.hydrated || current.accountId !== accountId) return;
    const from = current.teamIds.findIndex((id) => id === active.id);
    const to = current.teamIds.findIndex((id) => id === over.id);
    if (from < 0 || to < 0 || from === to) return;
    current.setTeamIds(arrayMove(current.teamIds, from, to));
  }

  return (
    <section
      id="profile-favorite-teams"
      aria-label="Мои команды"
      className="min-w-0 scroll-mt-20 rounded-lg border bg-card p-4 lg:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-h3">Мои команды</h2>
        {hydrated && <TeamPicker />}
      </div>
      {teamIds.length > 1 && (
        <p className="mt-1 text-body-sm text-muted-foreground">
          Перетащите команды, чтобы изменить их порядок на главной.
        </p>
      )}
      <p role="status" className="text-body-sm text-muted-foreground not-empty:mt-2">
        {syncStatus === 'error'
          ? 'Не удалось синхронизировать избранное.'
          : syncStatus === 'saving'
            ? 'Сохранение избранного…'
            : !hydrated
              ? 'Загрузка избранного…'
              : null}
      </p>
      {syncStatus === 'error' && (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="mt-2 cursor-pointer"
          onClick={refreshAccount}
        >
          Повторить
        </Button>
      )}
      {hydrated && teamIds.length === 0 && (
        <p
          className="mt-3 rounded-md border border-dashed px-4 py-6 text-center
            text-body-sm text-muted-foreground"
        >
          Пока нет избранных команд.
        </p>
      )}
      {hydrated && teamIds.length > 0 && (
        <DndContext
          key={accountId}
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={moveTeam}
          accessibility={{
            screenReaderInstructions: {
              draggable:
                'Нажмите пробел или Enter для захвата команды, стрелки вверх и вниз для перемещения, пробел или Enter для сохранения, Escape для отмены.',
            },
            announcements: {
              onDragStart: ({ active }) => {
                const id = teamIds.find((id) => id === active.id);
                return id === undefined
                  ? undefined
                  : `Выбрана команда ${teamName(id)}.`;
              },
              onDragOver: ({ over }) => {
                const position = teamIds.findIndex((id) => id === over?.id);
                return position < 0
                  ? undefined
                  : `Позиция ${position + 1} из ${teamIds.length}.`;
              },
              onDragEnd: ({ over }) =>
                over ? 'Перетаскивание завершено.' : 'Перемещение отменено.',
              onDragCancel: () => 'Перемещение отменено.',
            },
          }}
        >
          <SortableContext items={teamIds} strategy={verticalListSortingStrategy}>
            <ol aria-label="Порядок команд" className="mt-3 rounded-md border">
              {teamIds.map((id, index) => (
                <FavoriteRow
                  key={id}
                  id={id}
                  name={teamName(id)}
                  position={index + 1}
                  team={team(id)}
                  sortable={teamIds.length > 1}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
    </section>
  );
}
