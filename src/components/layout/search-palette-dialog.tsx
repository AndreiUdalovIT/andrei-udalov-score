'use client';

import { ChevronRight, Ellipsis, Trash2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';

import { FavoriteTeamMark } from '@/components/football/favorite-team-mark';
import type { SearchLoadState } from '@/components/football/search-index-provider';
import { TeamLogo } from '@/components/football/team-logo';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/components/ui/command';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { competitionConfig } from '@/lib/config/competitions';
import {
  resolveRecentSearches,
  searchResultKey,
  useSearchHistory,
} from '@/lib/football/search-history';
import { findSearchResults, type SearchResult } from '@/lib/football/search-index';

import { SearchPaletteActions } from './search-palette-actions';

function SearchResultItem({
  result,
  onSelect,
  onActions,
}: {
  result: SearchResult;
  onSelect: () => void;
  onActions: () => void;
}) {
  const team = result.kind === 'team';
  const label = team ? result.shortName : competitionConfig[result.code].label;
  const subtitle = team
    ? [
        result.name !== result.shortName ? result.name : null,
        result.competitions.length
          ? result.competitions
              .map((code) => competitionConfig[code].label)
              .join(' · ')
          : 'Вне текущих турниров',
      ]
        .filter(Boolean)
        .join(' · ')
    : result.name;
  return (
    <div role="presentation" className="flex items-stretch gap-1">
      <CommandItem
        value={searchResultKey(result)}
        onSelect={onSelect}
        className="min-h-13 min-w-0 flex-1 cursor-pointer gap-3 px-3 py-2
          has-[[data-favorite-team]]:data-[selected=false]:bg-primary-soft"
      >
        <TeamLogo src={team ? result.crest : result.emblem} name={label} size={28} />
        <span className="min-w-0 flex-1" title={subtitle}>
          <span className="block truncate text-body font-medium">{label}</span>
          <span className="block truncate text-caption text-muted-foreground">
            {subtitle}
          </span>
        </span>
        {team && <FavoriteTeamMark teamId={result.id} />}
        <CommandShortcut>
          <ChevronRight aria-hidden="true" className="size-4" />
        </CommandShortcut>
      </CommandItem>
      <CommandItem
        value={`actions-${searchResultKey(result)}`}
        aria-label={`Действия · ${label}`}
        title={`Действия · ${label}`}
        onSelect={onActions}
        className="min-h-13 w-11 shrink-0 cursor-pointer justify-center px-0
          text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Ellipsis aria-hidden="true" className="size-5" />
        <CommandShortcut className="hidden" />
      </CommandItem>
    </div>
  );
}

export function SearchPaletteDialog({
  open,
  onOpenChange,
  query,
  onQueryChange,
  actionTarget,
  onActionTargetChange,
  load,
  onRetry,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  query: string;
  onQueryChange: (query: string) => void;
  actionTarget: SearchResult | null;
  onActionTargetChange: (result: SearchResult | null) => void;
  load: SearchLoadState;
  onRetry: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const recent = useSearchHistory((state) => state.recent);
  const remember = useSearchHistory((state) => state.remember);
  const clearHistory = useSearchHistory((state) => state.clear);
  const hasQuery = query.trim().length > 0;
  const recentResults =
    !hasQuery && load.status === 'ready'
      ? resolveRecentSearches(load.index, recent)
      : [];
  const recentKeys = new Set(recentResults.map(searchResultKey));
  const results: SearchResult[] =
    load.status === 'ready'
      ? hasQuery
        ? findSearchResults(load.index, query)
        : load.index.competitions
            .map((competition) => ({
              ...competition,
              kind: 'competition' as const,
            }))
            .filter((competition) => !recentKeys.has(searchResultKey(competition)))
      : [];

  function showActions(result: SearchResult | null) {
    onActionTargetChange(result);
    inputRef.current?.focus({ preventScroll: true });
  }

  function select(result: SearchResult, href?: string) {
    remember(result);
    onOpenChange(false);
    router.push(
      href ??
        (result.kind === 'team'
          ? `/teams/${result.id}`
          : `/leagues/${competitionConfig[result.code].slug}`),
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={onCloseAutoFocus}
        className="top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0
          flex-col gap-0 rounded-none bg-background p-0 pt-[env(safe-area-inset-top)]
          pb-[env(safe-area-inset-bottom)] ring-0 sm:max-w-none lg:top-[12dvh]
          lg:left-1/2 lg:h-auto lg:max-h-[76dvh] lg:max-w-xl lg:-translate-x-1/2
          lg:rounded-xl lg:bg-popover lg:pt-0 lg:pb-0 lg:ring-1
          data-open:animate-none data-closed:animate-none"
      >
        <div className="flex items-center justify-between gap-2 px-4 pt-3">
          <DialogTitle className="text-h2 font-semibold">
            Поиск команд и лиг
          </DialogTitle>
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              aria-label="Закрыть поиск"
            >
              <X aria-hidden="true" />
            </Button>
          </DialogClose>
        </div>
        <DialogDescription className="sr-only">
          Введите название команды, лиги или сокращение.
        </DialogDescription>
        <Command
          label="Поиск команды или лиги"
          shouldFilter={false}
          loop
          className="min-h-0 flex-1 rounded-none! bg-transparent p-0
            [&_[data-slot=command-input-wrapper]]:px-4
            [&_[data-slot=input-group]]:h-11!"
        >
          <CommandInput
            ref={inputRef}
            value={query}
            onValueChange={(value) => {
              onActionTargetChange(null);
              onQueryChange(value);
            }}
            placeholder="Название или сокращение"
            className="text-base lg:text-body"
          />
          <CommandList
            label="Результаты поиска"
            className="max-h-none min-h-0 flex-1 overscroll-contain px-2 pt-2 pb-3
              lg:max-h-[min(60dvh,26rem)]"
          >
            {actionTarget ? (
              <SearchPaletteActions
                result={actionTarget}
                onNavigate={(href) => select(actionTarget, href)}
                onBack={() => showActions(null)}
                onClose={() => onOpenChange(false)}
              />
            ) : load.status === 'idle' || load.status === 'loading' ? (
              <p
                role="status"
                className="px-3 py-6 text-center text-body-sm text-muted-foreground"
              >
                Загрузка поиска…
              </p>
            ) : load.status === 'error' ? (
              <div className="space-y-3 px-3 py-6 text-center">
                <p role="alert" className="text-body-sm text-muted-foreground">
                  Не удалось загрузить поиск
                </p>
                <Button type="button" variant="outline" size="lg" onClick={onRetry}>
                  Повторить
                </Button>
              </div>
            ) : results.length === 0 && recentResults.length === 0 ? (
              <p
                role="status"
                className="px-3 py-6 text-center text-body-sm text-muted-foreground"
              >
                Ничего не найдено
              </p>
            ) : (
              <>
                {recentResults.length > 0 && (
                  <CommandGroup heading="Недавние">
                    {recentResults.map((result) => (
                      <SearchResultItem
                        key={searchResultKey(result)}
                        result={result}
                        onSelect={() => select(result)}
                        onActions={() => showActions(result)}
                      />
                    ))}
                    <CommandItem
                      value="clear-recent-searches"
                      onSelect={clearHistory}
                      className="min-h-11 cursor-pointer gap-3 px-3
                        text-muted-foreground"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                      Очистить историю
                    </CommandItem>
                  </CommandGroup>
                )}
                {results.length > 0 && (
                  <CommandGroup
                    heading={hasQuery ? 'Результаты' : 'Популярные турниры'}
                  >
                    {results.map((result) => (
                      <SearchResultItem
                        key={searchResultKey(result)}
                        result={result}
                        onSelect={() => select(result)}
                        onActions={() => showActions(result)}
                      />
                    ))}
                  </CommandGroup>
                )}
              </>
            )}
          </CommandList>
        </Command>
        <div
          className="hidden flex-wrap gap-3 border-t border-border px-4 py-2
            text-caption text-muted-foreground lg:flex"
        >
          <span>↑ ↓ выбор</span>
          <span>Enter открыть</span>
          <span>Esc закрыть</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
