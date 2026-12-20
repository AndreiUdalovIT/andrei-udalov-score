'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import {
  SegmentedControl,
  type SegmentOption,
} from '@/components/common/segmented-control';
import { Button } from '@/components/ui/button';
import { competitionConfig, siteCompetitionCodes } from '@/lib/config/competitions';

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

const tournamentOptions = [
  { value: null, label: 'Все турниры' },
  ...siteCompetitionCodes.map((code) => ({
    value: code,
    label: competitionConfig[code].label,
  })),
];

export function UpcomingControls({ selection }: { selection: UpcomingSelection }) {
  const router = useRouter();

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <nav aria-label="Турнир прогнозов" className="flex min-w-0 flex-wrap gap-2">
        {tournamentOptions.map(({ value, label }) => {
          const active = selection.competition === value;
          return (
            <Button
              key={value ?? 'all'}
              asChild
              size="lg"
              variant={active ? 'default' : 'outline'}
              className="rounded-full px-3 text-body-sm"
            >
              <Link
                href={upcomingHref({ ...selection, competition: value })}
                aria-current={active ? 'page' : undefined}
                prefetch={false}
                scroll={false}
              >
                {label}
              </Link>
            </Button>
          );
        })}
      </nav>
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
