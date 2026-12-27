'use client';

import { Clock, X } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';

import { Button } from '@/components/ui/button';
import { safeLocalStorage } from '@/lib/storage/safe-local-storage';
import { getSyncAge } from '@/lib/utils/sync-age';

import { LocalTime } from './local-time';
import { useSyncClock } from './sync-time';

const timestampOptions = {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
} as const;

function subscribeToStorage(onChange: () => void) {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
}

export function StaleDataBanner({
  updatedAt,
  scope,
  message,
  timestampLabel = 'Последняя синхронизация',
  staleAfterMs,
}: {
  updatedAt: string;
  scope: string;
  message: string;
  timestampLabel?: string;
  staleAfterMs?: number;
}) {
  const now = useSyncClock();
  const storageKey = `football-stale:${scope}`;
  const [dismissed, setDismissed] = useState<{
    scope: string;
    updatedAt: string;
  } | null>(null);
  const savedDismissal = useSyncExternalStore(
    subscribeToStorage,
    () => {
      const value = safeLocalStorage.getItem(storageKey);
      return typeof value === 'string' ? value : null;
    },
    () => null,
  );

  if (
    now === null ||
    !getSyncAge(updatedAt, now, staleAfterMs)?.isStale ||
    (dismissed?.scope === scope && dismissed.updatedAt === updatedAt) ||
    savedDismissal === updatedAt
  ) {
    return null;
  }

  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-lg border border-status-live/35
        bg-status-live/10 py-1 pr-1 pl-3 text-body-sm sm:pl-4"
    >
      <Clock aria-hidden="true" className="size-4 shrink-0 text-status-live" />
      <p className="min-w-0 flex-1 text-pretty">
        {message} {timestampLabel} —{' '}
        <LocalTime value={updatedAt} options={timestampOptions} />.
      </p>
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        className="cursor-pointer"
        aria-label="Скрыть уведомление об обновлении"
        onClick={() => {
          safeLocalStorage.setItem(storageKey, updatedAt);
          setDismissed({ scope, updatedAt });
        }}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
