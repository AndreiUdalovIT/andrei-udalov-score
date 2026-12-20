import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

import { MatchFeedBoundary } from '../match-feed-boundary';
import { AccuracyPredictions } from './accuracy-predictions';
import { accuracyHref, selectAccuracy } from './accuracy-selection';
import { SeasonPredictions, seasonHref } from './season-predictions';
import { UpcomingControls } from './upcoming-controls';
import { UpcomingPredictions } from './upcoming-predictions';
import { selectUpcoming, upcomingHref } from './upcoming-selection';

export const metadata: Metadata = { title: 'Прогнозы' };

const predictionTabs = [
  { value: 'upcoming', label: 'Ближайшие матчи' },
  { value: 'season', label: 'Прогноз сезона' },
  { value: 'accuracy', label: 'Точность модели' },
  { value: 'method', label: 'Методология' },
] as const;

async function PredictionsContent({
  searchParams,
}: Pick<PageProps<'/predictions'>, 'searchParams'>) {
  const query = await searchParams;
  const { tab } = query;
  const upcoming = selectUpcoming(query);
  const seasonCompetition = upcoming.competition ?? 'PL';
  const accuracy = selectAccuracy(query);
  const activeTab =
    predictionTabs.find(({ value }) => value === tab) ?? predictionTabs[0];
  const activeHref = {
    upcoming: upcomingHref(upcoming),
    season: seasonHref(seasonCompetition),
    accuracy: accuracyHref(accuracy),
    method: '/predictions?tab=method',
  }[activeTab.value];

  return (
    <div className="min-w-0 space-y-4">
      <nav
        aria-label="Разделы прогнозов"
        className="flex flex-wrap gap-x-1 border-b border-border"
      >
        {predictionTabs.map(({ value, label }) => (
          <Link
            key={value}
            href={
              value === activeTab.value ? activeHref : `/predictions?tab=${value}`
            }
            aria-current={activeTab.value === value ? 'page' : undefined}
            prefetch={false}
            scroll={false}
            className="inline-flex min-h-11 items-center border-b-2
              border-transparent px-2 text-body font-medium text-muted-foreground
              hover:text-foreground focus-visible:outline-2
              focus-visible:-outline-offset-2 focus-visible:outline-ring
              aria-[current=page]:border-primary aria-[current=page]:text-foreground"
          >
            {label}
          </Link>
        ))}
      </nav>

      <section aria-label={activeTab.label} className="space-y-3">
        <h2 className="text-h2 font-semibold">
          {activeTab.value === 'upcoming' ? 'Матчи на 7 дней' : activeTab.label}
        </h2>
        {activeTab.value === 'upcoming' ? (
          <>
            <UpcomingControls selection={upcoming} />
            <MatchFeedBoundary
              key={upcomingHref(upcoming)}
              title="Не удалось загрузить прогнозы"
            >
              <Suspense
                fallback={
                  <Skeleton
                    role="status"
                    aria-label="Загрузка ближайших матчей"
                    className="h-42 rounded-lg"
                  />
                }
              >
                <UpcomingPredictions selection={upcoming} />
              </Suspense>
            </MatchFeedBoundary>
          </>
        ) : activeTab.value === 'season' ? (
          <SeasonPredictions competition={seasonCompetition} />
        ) : activeTab.value === 'accuracy' ? (
          <AccuracyPredictions selection={accuracy} />
        ) : (
          <EmptyState title="Раздел в разработке" />
        )}
      </section>
    </div>
  );
}

export default function PredictionsPage({
  searchParams,
}: PageProps<'/predictions'>) {
  return (
    <div className="space-y-4 py-6">
      <h1 className="text-h1 font-semibold">Прогнозы</h1>
      <Suspense
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка раздела прогнозов"
            className="h-28 rounded-lg"
          />
        }
      >
        <PredictionsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
