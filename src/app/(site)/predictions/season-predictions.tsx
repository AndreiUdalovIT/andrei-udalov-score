import { Suspense } from 'react';

import { PublishedSeasonForecast } from '@/components/football/published-season-forecast';
import { Skeleton } from '@/components/ui/skeleton';
import {
  competitionConfig,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';

import { PredictionTournamentNavigation } from './prediction-tournament-navigation';

export function seasonHref(competition: SiteCompetitionCode | null): string {
  const params = new URLSearchParams({ tab: 'season' });
  if (competition && competition !== 'PL') {
    params.set('comp', competitionConfig[competition].slug);
  }
  return `/predictions?${params}`;
}

export function SeasonPredictions({
  competition,
}: {
  competition: SiteCompetitionCode;
}) {
  return (
    <div className="min-w-0 space-y-3">
      <PredictionTournamentNavigation
        label="Турнир прогноза сезона"
        competition={competition}
        hrefFor={seasonHref}
      />
      <Suspense
        key={competition}
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка прогноза сезона"
            className="h-42 rounded-lg"
          />
        }
      >
        <PublishedSeasonForecast code={competition} />
      </Suspense>
    </div>
  );
}
