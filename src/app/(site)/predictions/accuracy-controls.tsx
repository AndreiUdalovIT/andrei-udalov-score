'use client';

import { useRouter } from 'next/navigation';

import {
  SegmentedControl,
  type SegmentOption,
} from '@/components/common/segmented-control';
import type { SiteAccuracyPeriod } from '@/server/queries/accuracy-metrics';

import { accuracyHref, type AccuracySelection } from './accuracy-selection';
import { PredictionTournamentNavigation } from './prediction-tournament-navigation';

const periods: readonly SegmentOption<SiteAccuracyPeriod>[] = [
  { value: 'd7', label: '7 дней' },
  { value: 'd30', label: '30 дней' },
  { value: 'season', label: 'Сезон' },
];

export function AccuracyControls({ selection }: { selection: AccuracySelection }) {
  const router = useRouter();

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <SegmentedControl
        label="Период оценки"
        options={periods}
        value={selection.period}
        onChange={(period) =>
          router.push(accuracyHref({ ...selection, period }), { scroll: false })
        }
        className="max-w-full flex-wrap [&_[role=radio]]:px-2.5
          sm:[&_[role=radio]]:px-3.5"
      />
      <PredictionTournamentNavigation
        label="Турнир точности модели"
        competition={selection.competition}
        includeAll
        hrefFor={(competition) => accuracyHref({ ...selection, competition })}
      />
    </div>
  );
}
