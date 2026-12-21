'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { useSearchIndex } from '@/components/football/search-index-provider';
import { useSearchHistory } from '@/lib/football/search-history';
import type { SearchResult } from '@/lib/football/search-index';

import { SearchPaletteDialog } from './search-palette-dialog';

const SearchPaletteContext = createContext<{
  open: boolean;
  openSearch: (trigger?: HTMLElement) => void;
} | null>(null);

export function useSearchPalette() {
  const palette = useContext(SearchPaletteContext);
  if (!palette) throw new Error('SearchPaletteProvider is missing');
  return palette;
}

export function SearchPaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [actionTarget, setActionTarget] = useState<SearchResult | null>(null);
  const { load, loadIndex } = useSearchIndex();
  const focusBeforeOpen = useRef<HTMLElement | null>(null);

  const openSearch = useCallback(
    (trigger?: HTMLElement) => {
      if (open) return;
      focusBeforeOpen.current =
        trigger ??
        (document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null);
      if (!useSearchHistory.persist.hasHydrated()) {
        void useSearchHistory.persist.rehydrate();
      }
      setQuery('');
      setActionTarget(null);
      setOpen(true);
      if (load.status !== 'ready') void loadIndex();
    },
    [open, load.status, loadIndex],
  );

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.isComposing ||
        event.repeat ||
        (event.key.toLowerCase() !== 'k' && event.code !== 'KeyK')
      )
        return;

      event.preventDefault();
      event.stopPropagation();
      if (open) setOpen(false);
      else openSearch();
    }

    document.addEventListener('keydown', handleShortcut, true);
    return () => document.removeEventListener('keydown', handleShortcut, true);
  }, [open, openSearch]);

  function restoreFocus(event: Event) {
    event.preventDefault();
    const previous = focusBeforeOpen.current;
    focusBeforeOpen.current = null;
    const target =
      previous?.isConnected &&
      previous !== document.body &&
      previous.getClientRects().length
        ? previous
        : [...document.querySelectorAll<HTMLElement>('[data-search-trigger]')].find(
            (element) => element.getClientRects().length > 0,
          );
    target?.focus({ preventScroll: true });
  }

  return (
    <SearchPaletteContext.Provider value={{ open, openSearch }}>
      {children}
      <SearchPaletteDialog
        open={open}
        onOpenChange={setOpen}
        query={query}
        onQueryChange={setQuery}
        actionTarget={actionTarget}
        onActionTargetChange={setActionTarget}
        load={load}
        onRetry={loadIndex}
        onCloseAutoFocus={restoreFocus}
      />
    </SearchPaletteContext.Provider>
  );
}
