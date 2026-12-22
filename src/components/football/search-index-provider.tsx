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

import type { SearchIndex } from '@/lib/football/search-index';

export type SearchLoadState =
  { status: 'idle' | 'loading' | 'error' } | { status: 'ready'; index: SearchIndex };

const SearchIndexContext = createContext<{
  load: SearchLoadState;
  loadIndex: () => Promise<void>;
} | null>(null);

export function useSearchIndex() {
  const context = useContext(SearchIndexContext);
  if (!context) throw new Error('SearchIndexProvider is missing');
  return context;
}

export function SearchIndexProvider({ children }: { children: ReactNode }) {
  const [load, setLoad] = useState<SearchLoadState>({ status: 'idle' });
  const request = useRef<AbortController | null>(null);

  const loadIndex = useCallback(async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoad({ status: 'loading' });

    try {
      const response = await fetch('/api/search', {
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('search unavailable');
      const index: SearchIndex = await response.json();
      if (!Array.isArray(index.teams) || !Array.isArray(index.competitions)) {
        throw new Error('invalid search index');
      }
      if (!controller.signal.aborted) setLoad({ status: 'ready', index });
    } catch {
      if (!controller.signal.aborted) setLoad({ status: 'error' });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );

  return (
    <SearchIndexContext.Provider value={{ load, loadIndex }}>
      {children}
    </SearchIndexContext.Provider>
  );
}
