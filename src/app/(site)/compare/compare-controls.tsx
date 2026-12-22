'use client';

import { ArrowLeftRight, ChevronDown, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';

import { FavoriteTeamMark } from '@/components/football/favorite-team-mark';
import { TeamLogo } from '@/components/football/team-logo';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { competitionConfig } from '@/lib/config/competitions';
import { cn } from '@/lib/utils';

import {
  compareHref,
  type CompareSelection,
  type CompareTeam,
} from './compare-selection';

function competitionLabels(team: CompareTeam) {
  return team.competitions.length > 0
    ? team.competitions.map((code) => competitionConfig[code].label)
    : ['Вне текущих турниров'];
}

function CompareTeamPicker({
  label,
  side,
  team,
  teams,
  excludedId,
  disabled,
  onSelect,
}: {
  label: string;
  side: 'a' | 'b';
  team: CompareTeam | undefined;
  teams: readonly CompareTeam[];
  excludedId: number | null;
  disabled: boolean;
  onSelect: (id: number | null) => void;
}) {
  const [open, setOpen] = useState(false);

  function choose(id: number | null) {
    setOpen(false);
    onSelect(id);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={team ? `${label} — ${team.name}` : label}
          className={cn(
            `flex min-w-0 flex-col items-center justify-center gap-2 rounded-lg
            border border-t-2 border-border bg-card p-3 text-center transition-colors
            hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring
            disabled:opacity-60 has-[[data-favorite-team]]:bg-primary-soft
            has-[[data-favorite-team]]:hover:bg-primary/20 sm:flex-row
            sm:justify-start sm:gap-3 sm:p-4 sm:text-left`,
            side === 'a' ? 'border-t-team-a' : 'border-t-team-b',
          )}
        >
          {team ? (
            <TeamLogo src={team.crest} name={team.name} tla={team.tla} size={40} />
          ) : (
            <span
              className="grid size-10 shrink-0 place-items-center rounded-lg border
                border-dashed border-border text-muted-foreground"
            >
              <Plus aria-hidden="true" className="size-5" />
            </span>
          )}
          <span className="w-full min-w-0 sm:w-auto sm:flex-1">
            <span
              className="flex min-w-0 items-center justify-center gap-1.5 text-body
                font-semibold sm:justify-start"
            >
              <span className="min-w-0 wrap-anywhere">
                {team?.shortName || 'Выбрать команду'}
              </span>
              <FavoriteTeamMark teamId={team?.id} />
            </span>
            {team && (
              <span
                className="mt-1 block text-caption wrap-anywhere
                  text-muted-foreground"
              >
                {competitionLabels(team).join(' · ')}
              </span>
            )}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="hidden size-4 shrink-0 text-muted-foreground sm:block"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align={side === 'a' ? 'start' : 'end'}
        aria-label={label}
        className="w-[min(24rem,calc(100vw-2rem))] p-1"
      >
        <Command label="Найти клуб">
          <CommandInput placeholder="Найти клуб" aria-label="Найти клуб" />
          <CommandList className="max-h-56 overscroll-contain">
            <CommandEmpty>Клуб не найден</CommandEmpty>
            {team && (
              <CommandItem
                value="clear-team"
                keywords={['Убрать команду']}
                onSelect={() => choose(null)}
              >
                Убрать команду
              </CommandItem>
            )}
            {teams.map((club) => {
              const leagues = competitionLabels(club);

              return (
                <CommandItem
                  key={club.id}
                  value={String(club.id)}
                  keywords={[club.name, club.shortName, club.tla, ...leagues]}
                  disabled={club.id === excludedId}
                  data-checked={club.id === team?.id ? 'true' : undefined}
                  onSelect={() => choose(club.id)}
                  className="min-h-11 cursor-pointer"
                >
                  <TeamLogo src={club.crest} name={club.name} size={24} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium wrap-anywhere">
                      {club.shortName}
                    </span>
                    <span
                      className="block text-caption wrap-anywhere
                        text-muted-foreground"
                    >
                      {leagues.join(' · ')}
                    </span>
                  </span>
                  <FavoriteTeamMark teamId={club.id} />
                </CommandItem>
              );
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function CompareControls({
  teams,
  selection,
}: {
  teams: readonly CompareTeam[];
  selection: CompareSelection;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const controlsRef = useRef<HTMLDivElement>(null);
  const [scrolledAway, setScrolledAway] = useState(false);
  const teamA = teams.find(({ id }) => id === selection.a);
  const teamB = teams.find(({ id }) => id === selection.b);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setScrolledAway(
          !entry.isIntersecting &&
            entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 56),
        );
      },
      { rootMargin: '-56px 0px 0px 0px' },
    );
    observer.observe(controls);
    return () => observer.disconnect();
  }, []);

  function update(next: CompareSelection) {
    startTransition(() => router.push(compareHref(next), { scroll: false }));
  }

  return (
    <>
      <div
        ref={controlsRef}
        role="group"
        aria-label="Команды для сравнения"
        className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch
          gap-2 sm:gap-3"
      >
        <CompareTeamPicker
          label="Первая команда"
          side="a"
          team={teamA}
          teams={teams}
          excludedId={selection.b}
          disabled={isPending}
          onSelect={(a) => update({ ...selection, a })}
        />
        <Button
          type="button"
          variant="outline"
          size="icon-lg"
          className="self-center rounded-full bg-card"
          aria-label="Поменять команды местами"
          title="Поменять команды местами"
          disabled={isPending || (selection.a === null && selection.b === null)}
          onClick={() => update({ a: selection.b, b: selection.a })}
        >
          <ArrowLeftRight aria-hidden="true" />
        </Button>
        <CompareTeamPicker
          label="Вторая команда"
          side="b"
          team={teamB}
          teams={teams}
          excludedId={selection.a}
          disabled={isPending}
          onSelect={(b) => update({ ...selection, b })}
        />
      </div>
      {teamA && teamB && (
        <div
          role="group"
          aria-label="Выбранные команды"
          aria-hidden={!scrolledAway}
          className={cn(
            `sticky top-14 z-10 -mx-4 -mt-4 -mb-12 grid h-12 shrink-0
            grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b
            bg-background px-4 lg:hidden`,
            !scrolledAway && 'invisible',
          )}
        >
          <span
            className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center
              gap-2"
          >
            <TeamLogo
              src={teamA.crest}
              name={teamA.name}
              size={20}
              className="rounded-full ring-2 ring-team-a"
            />
            <span className="flex min-w-0 items-center gap-1">
              <span
                className="min-w-0 truncate text-body-sm font-semibold"
                title={teamA.name}
              >
                {teamA.shortName}
              </span>
              <FavoriteTeamMark teamId={teamA.id} />
            </span>
          </span>
          <span className="text-caption text-muted-foreground" aria-hidden="true">
            —
          </span>
          <span
            className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center
              gap-2"
          >
            <span className="flex min-w-0 items-center justify-end gap-1">
              <FavoriteTeamMark teamId={teamB.id} />
              <span
                className="min-w-0 truncate text-right text-body-sm font-semibold"
                title={teamB.name}
              >
                {teamB.shortName}
              </span>
            </span>
            <TeamLogo
              src={teamB.crest}
              name={teamB.name}
              size={20}
              className="rounded-full ring-2 ring-team-b"
            />
          </span>
        </div>
      )}
    </>
  );
}
