import { Suspense } from 'react';

import { PublishedSeasonForecast } from '@/components/football/published-season-forecast';
import { TournamentNavigation } from '@/components/football/tournament-navigation';
import { Skeleton } from '@/components/ui/skeleton';
import {
  competitionConfig,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';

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
      <TournamentNavigation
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
