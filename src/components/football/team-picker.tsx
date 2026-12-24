'use client';

import { Pencil, Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';

import { Chips, type ChipItem } from '@/components/common/chips';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  competitionConfig,
  siteCompetitionCodes,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import { useFavoriteTeams } from '@/lib/football/favorite-teams';
import { findTeamOptions } from '@/lib/football/search-index';

import { useSearchIndex } from './search-index-provider';
import { TeamLogo } from './team-logo';

type CompetitionFilter = 'all' | SiteCompetitionCode;

const filters: readonly ChipItem<CompetitionFilter>[] = [
  { value: 'all', label: 'Все' },
  ...siteCompetitionCodes.map((code) => ({
    value: code,
    label: competitionConfig[code].label,
  })),
];

export function TeamPicker() {
  const teamIds = useFavoriteTeams((state) => state.teamIds);
  const hydrated = useFavoriteTeams((state) => state.hydrated);
  const scopeVersion = useFavoriteTeams((state) => state.scopeVersion);
  const saveTeamIds = useFavoriteTeams((state) => state.setTeamIds);
  const { load, loadIndex } = useSearchIndex();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<number[]>([]);
  const [original, setOriginal] = useState<number[]>([]);
  const [draftScope, setDraftScope] = useState(scopeVersion);
  const [query, setQuery] = useState('');
  const [competition, setCompetition] = useState<CompetitionFilter>('all');
  const inputRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  function changeOpen(next: boolean) {
    if (next) {
      setDraft(teamIds);
      setOriginal(teamIds);
      setDraftScope(scopeVersion);
      setQuery('');
      setCompetition('all');
      if (load.status !== 'ready') void loadIndex();
    }
    setOpen(next);
  }

  function toggleTeam(teamId: number) {
    setDraft((selected) =>
      selected.includes(teamId)
        ? selected.filter((id) => id !== teamId)
        : [...selected, teamId],
    );
  }

  function confirm() {
    if (hydrated && draftScope === scopeVersion) saveTeamIds(draft, original);
    setOpen(false);
  }

  const options =
    open && load.status === 'ready'
      ? findTeamOptions(load.index, query, competition)
      : [];
  const missingIds =
    open && load.status === 'ready' && !query.trim() && competition === 'all'
      ? draft.filter((id) => !load.index.teams.some((team) => team.id === id))
      : [];

  return (
    <Dialog open={open && draftScope === scopeVersion} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="cursor-pointer"
          disabled={!hydrated}
        >
          {teamIds.length ? (
            <Pencil aria-hidden="true" />
          ) : (
            <Plus aria-hidden="true" />
          )}
          {teamIds.length ? 'Изменить команды' : 'Выбрать команды'}
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const target = window.matchMedia('(min-width: 1024px)').matches
            ? inputRef.current
            : titleRef.current;
          target?.focus({ preventScroll: true });
        }}
        className="top-auto bottom-0 left-0 flex h-[min(85dvh,42rem)] max-w-none
          translate-x-0 translate-y-0 flex-col gap-0 rounded-t-xl rounded-b-none p-0
          sm:max-w-none lg:top-1/2 lg:bottom-auto lg:left-1/2 lg:h-[min(82dvh,42rem)]
          lg:max-w-xl lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-xl
          data-open:animate-none data-closed:animate-none"
      >
        <div
          className="flex shrink-0 items-start justify-between gap-3 px-4 pt-4 pb-3"
        >
          <div className="min-w-0 space-y-1">
            <DialogTitle
              ref={titleRef}
              tabIndex={-1}
              className="text-h2 font-semibold outline-none"
            >
              Выбрать команды
            </DialogTitle>
            <DialogDescription>
              Отметьте любимые клубы и сохраните список.
            </DialogDescription>
          </div>
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              aria-label="Закрыть выбор команд"
              className="cursor-pointer"
            >
              <X aria-hidden="true" />
            </Button>
          </DialogClose>
        </div>
        <div className="min-w-0 shrink-0 space-y-3 px-4 pb-3">
          <Input
            ref={inputRef}
            type="search"
            aria-label="Найти команду"
            placeholder="Название или сокращение"
            className="h-11"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <Chips
            items={filters}
            value={competition}
            onChange={setCompetition}
            label="Турнир"
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
          {load.status === 'idle' || load.status === 'loading' ? (
            <p role="status" className="px-3 py-6 text-center text-muted-foreground">
              Загрузка команд…
            </p>
          ) : load.status === 'error' ? (
            <div className="space-y-3 px-3 py-6 text-center">
              <p role="alert" className="text-muted-foreground">
                Не удалось загрузить команды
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
          ) : options.length === 0 && missingIds.length === 0 ? (
            <p role="status" className="px-3 py-6 text-center text-muted-foreground">
              Команды не найдены
            </p>
          ) : (
            <ul aria-label="Команды" className="space-y-1">
              {options.map((team) => (
                <li key={team.id}>
                  <label
                    className="flex min-h-13 cursor-pointer items-center gap-3
                      rounded-lg px-3 py-2 hover:bg-muted/70
                      has-checked:bg-primary-soft"
                  >
                    <TeamLogo src={team.crest} name={team.name} size={28} />
                    <span className="min-w-0 flex-1">
                      <span
                        className="block truncate text-body font-medium"
                        title={team.name}
                      >
                        {team.shortName}
                      </span>
                      <span
                        className="block truncate text-caption text-muted-foreground"
                      >
                        {team.competitions.length
                          ? team.competitions
                              .map((code) => competitionConfig[code].label)
                              .join(' · ')
                          : 'Вне текущих турниров'}
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      aria-label={team.name}
                      checked={draft.includes(team.id)}
                      onChange={() => toggleTeam(team.id)}
                      className="size-5 shrink-0 cursor-pointer accent-primary"
                    />
                  </label>
                </li>
              ))}
              {missingIds.map((id) => (
                <li key={id}>
                  <label
                    className="flex min-h-13 cursor-pointer items-center
                      justify-between gap-3 rounded-lg bg-primary-soft px-3 py-2"
                  >
                    <span className="min-w-0 flex-1 text-body">
                      Команда №{id} · нет в индексе
                    </span>
                    <input
                      type="checkbox"
                      aria-label={`Команда №${id}`}
                      checked
                      onChange={() => toggleTeam(id)}
                      className="size-5 shrink-0 cursor-pointer accent-primary"
                    />
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2
            border-t border-border px-4 pt-3
            pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <span aria-live="polite" className="text-body-sm text-muted-foreground">
            Выбрано: {draft.length}
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="lg"
              onClick={() => setDraft([])}
              disabled={draft.length === 0}
              className="cursor-pointer"
            >
              Сбросить
            </Button>
            <Button
              type="button"
              size="lg"
              onClick={confirm}
              disabled={!hydrated || draftScope !== scopeVersion}
              className="cursor-pointer"
            >
              Сохранить
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
