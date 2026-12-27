import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { Skeleton } from '@/components/ui/skeleton';

import { accuracyHref } from './predictions/accuracy-selection';

const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 0,
});
const score = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

async function AccuracyValues() {
  if (!process.env.DATABASE_URL) {
    return (
      <p role="alert" className="text-body-sm text-muted-foreground">
        Данные точности модели недоступны
      </p>
    );
  }

  await connection();
  let summary;
  try {
    const { getSiteWeeklyAccuracy } =
      await import('@/server/queries/accuracy-metrics');
    summary = await getSiteWeeklyAccuracy();
  } catch (error) {
    unstable_rethrow(error);
    console.error('weekly model accuracy could not be loaded');
    return (
      <p role="alert" className="text-body-sm text-muted-foreground">
        Не удалось загрузить точность модели
      </p>
    );
  }

  if (!summary.metrics) {
    return (
      <p className="text-body-sm text-muted-foreground">
        За этот период ещё нет завершённых матчей с опубликованным прогнозом
      </p>
    );
  }

  const { sampleSize, correctCount, metrics } = summary;
  return (
    <div className="space-y-3">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 tabular-nums">
          <span className="text-[2rem] leading-none font-semibold">
            {correctCount}
          </span>
          <span className="text-body text-muted-foreground">из {sampleSize}</span>
          <span className="ml-auto text-body font-semibold">
            {percent.format(metrics.accuracy)}
          </span>
        </div>
        <p className="mt-1 text-caption text-muted-foreground">Угадано исходов</p>
      </div>
      <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full bg-win"
          style={{ width: `${metrics.accuracy * 100}%` }}
        />
      </div>
      <div className="space-y-1 border-t border-border pt-3">
        <dl className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-body-sm">
          <dt className="text-muted-foreground">Brier score</dt>
          <dd className="font-semibold tabular-nums">
            {score.format(metrics.brierScore)}
          </dd>
        </dl>
        <p className="text-caption text-muted-foreground">
          Меньше — лучше. Равные шансы — {score.format(metrics.uniformBrierScore)}.
        </p>
      </div>
    </div>
  );
}

export function HomeAccuracy() {
  return (
    <section
      aria-labelledby="home-accuracy-heading"
      className="space-y-3 rounded-lg border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h2 id="home-accuracy-heading" className="text-base font-semibold">
          <Link
            href={accuracyHref({ competition: null, period: 'd7' })}
            prefetch={false}
            className="inline-flex items-center gap-1 hover:text-primary
              focus-visible:outline-2 focus-visible:outline-ring"
          >
            Точность модели
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </Link>
        </h2>
        <span className="text-caption text-muted-foreground">за 7 дней</span>
      </div>
      <Suspense
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка точности модели"
            className="h-26"
          />
        }
      >
        <AccuracyValues />
      </Suspense>
    </section>
  );
}
