import 'server-only';

import { unstable_rethrow } from 'next/navigation';
import { cache } from 'react';

import { LocalTime } from '@/components/common/local-time';
import { StaleDataBanner } from '@/components/common/stale-data-banner';
import type { SiteCompetitionCode } from '@/lib/config/competitions';

import { Logo } from './logo';
import { SyncIndicator } from './sync-indicator';

// Share one journal snapshot across the header and footer in a server render.
const getLastSyncedAt = cache(
  async (competition: SiteCompetitionCode | null = null, day?: string) => {
    if (!process.env.DATABASE_URL) return null;

    try {
      const { getLastSuccessfulSyncAt } =
        await import('@/server/queries/sync-status');
      return (
        (
          await getLastSuccessfulSyncAt(competition ? [competition] : undefined, day)
        )?.toISOString() ?? null
      );
    } catch (error) {
      unstable_rethrow(error);
      console.error('site sync time could not be loaded');
      return null;
    }
  },
);

export async function SiteSyncLogo() {
  const lastSyncedAt = await getLastSyncedAt();
  const title = lastSyncedAt
    ? `Данные обновлены ${new Date(lastSyncedAt).toLocaleString('ru-RU', { timeZone: 'UTC' })} UTC`
    : undefined;

  return <Logo title={title} />;
}

export async function SiteSyncIndicator({ className }: { className?: string }) {
  const lastSyncedAt = await getLastSyncedAt();
  return <SyncIndicator lastSyncedAt={lastSyncedAt} className={className} />;
}

export async function SiteSyncTimestamp() {
  const lastSyncedAt = await getLastSyncedAt();
  if (!lastSyncedAt) return null;

  return (
    <span>
      Обновлено{' '}
      <LocalTime
        value={lastSyncedAt}
        options={{
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }}
      />
    </span>
  );
}

export async function ScheduleStaleData({
  day,
  competition = null,
}: {
  day: string;
  competition?: SiteCompetitionCode | null;
}) {
  const updatedAt = await getLastSyncedAt(competition, day);
  if (!updatedAt) return null;

  return (
    <StaleDataBanner
      updatedAt={updatedAt}
      scope={`matches:${competition ?? 'all'}:${day}`}
      message="Расписание может быть устаревшим."
    />
  );
}
