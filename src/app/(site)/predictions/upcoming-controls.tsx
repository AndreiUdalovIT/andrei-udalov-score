'use client';

import { useRouter } from 'next/navigation';

import {
  SegmentedControl,
  type SegmentOption,
} from '@/components/common/segmented-control';

import { PredictionTournamentNavigation } from './prediction-tournament-navigation';
import {
  upcomingHref,
  type UpcomingSelection,
  type UpcomingSort,
} from './upcoming-selection';

const sortOptions: readonly SegmentOption<UpcomingSort>[] = [
  {
    value: 'time',
    label: (
      <>
        <span className="sm:hidden">Время</span>
        <span className="hidden sm:inline">По времени</span>
      </>
    ),
  },
  {
    value: 'conf',
    label: (
      <>
        <span className="sm:hidden">Уверенные</span>
        <span className="hidden sm:inline">Самые уверенные</span>
      </>
    ),
  },
  {
    value: 'even',
    label: (
      <>
        <span className="sm:hidden">Равные</span>
        <span className="hidden sm:inline">Самые равные</span>
      </>
    ),
  },
];

export function UpcomingControls({ selection }: { selection: UpcomingSelection }) {
  const router = useRouter();

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <PredictionTournamentNavigation
        label="Турнир прогнозов"
        competition={selection.competition}
        includeAll
        hrefFor={(competition) => upcomingHref({ ...selection, competition })}
      />
      <SegmentedControl
        label="Сортировка прогнозов"
        options={sortOptions}
        value={selection.sort}
        onChange={(sort) =>
          router.push(upcomingHref({ ...selection, sort }), { scroll: false })
        }
        className="max-w-full flex-wrap [&_[role=radio]]:px-2.5
          sm:[&_[role=radio]]:px-3.5"
      />
    </div>
  );
}
