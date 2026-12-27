import 'server-only';

import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import type { SiteCompetitionCode } from '@/lib/config/competitions';

import { SeasonForecastPanel } from './season-forecast-panel';
import {
  SeasonForecastUnavailable,
  SeasonForecastFreshness,
} from './season-forecast-unavailable';

export async function PublishedSeasonForecast({
  code,
}: {
  code: SiteCompetitionCode;
}) {
  if (!process.env.DATABASE_URL) {
    return <EmptyState title="Данные прогноза недоступны" />;
  }

  let published;
  try {
    const { getCurrentSeasonForecast } =
      await import('@/server/queries/season-forecasts');
    published = await getCurrentSeasonForecast(code);
  } catch (error) {
    unstable_rethrow(error);
    console.error('season forecast could not be loaded');
    return <EmptyState title="Не удалось загрузить прогноз сезона" />;
  }

  if (published.status === 'unpublished') {
    return (
      <SeasonForecastUnavailable
        competitionCode={code}
        failure={published.failure}
      />
    );
  }

  return (
    <div className="space-y-3">
      <SeasonForecastFreshness
        code={code}
        season={published.forecast.inputSnapshot.season}
        dataCutoff={published.dataCutoff}
        failure={published.failure}
      />
      <SeasonForecastPanel
        key={published.id}
        published={published.forecast}
        teamsById={published.teamsById}
      />
    </div>
  );
}
