import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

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
  const { tab } = await searchParams;
  const activeTab =
    predictionTabs.find(({ value }) => value === tab) ?? predictionTabs[0];

  return (
    <div className="min-w-0 space-y-4">
      <nav
        aria-label="Разделы прогнозов"
        className="flex flex-wrap gap-x-1 border-b border-border"
      >
        {predictionTabs.map(({ value, label }) => (
          <Link
            key={value}
            href={`/predictions?tab=${value}`}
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

      <section aria-labelledby="predictions-section-heading" className="space-y-3">
        <h2 id="predictions-section-heading" className="text-h2 font-semibold">
          {activeTab.label}
        </h2>
        <EmptyState title="Раздел в разработке" />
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
