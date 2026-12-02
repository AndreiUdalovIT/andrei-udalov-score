'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRouter } from 'next/navigation';

import {
  SegmentedControl,
  type SegmentOption,
} from '@/components/common/segmented-control';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export type LeagueMatchView = 'rounds' | 'dates';

export type LeagueMatchPeriod = {
  selected: string;
  options: { value: string; label: string }[];
};

const views: readonly SegmentOption<LeagueMatchView>[] = [
  { value: 'rounds', label: 'По турам' },
  { value: 'dates', label: 'По датам' },
];

export function LeagueMatchesNavigation({
  slug,
  view,
  period,
}: {
  slug: string;
  view: LeagueMatchView;
  period: LeagueMatchPeriod | null;
}) {
  const router = useRouter();
  const byDates = view === 'dates';
  const base = `/leagues/${slug}?tab=matches`;
  const dates = `${base}&view=dates`;
  const index =
    period?.options.findIndex(({ value }) => value === period.selected) ?? -1;
  const previous = period?.options[index - 1];
  const next = period?.options[index + 1];

  function openPeriod(value: string) {
    router.push(byDates ? `${dates}&week=${value}` : `${base}&round=${value}`, {
      scroll: false,
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl
        label="Просмотр матчей"
        options={views}
        value={view}
        onChange={(value) =>
          router.push(value === 'dates' ? dates : base, { scroll: false })
        }
      />
      {period && (
        <nav
          aria-label={byDates ? 'Выбор недели' : 'Выбор тура'}
          className="flex items-center gap-1"
        >
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            aria-label={byDates ? 'Предыдущая неделя' : 'Предыдущий тур'}
            disabled={!previous}
            onClick={() => previous && openPeriod(previous.value)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Select value={period.selected} onValueChange={openPeriod}>
            <SelectTrigger
              aria-label={byDates ? 'Неделя' : 'Тур'}
              className={byDates ? 'min-h-11 w-44' : 'min-h-11 w-28'}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {period.options.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            aria-label={byDates ? 'Следующая неделя' : 'Следующий тур'}
            disabled={!next}
            onClick={() => next && openPeriod(next.value)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </nav>
      )}
    </div>
  );
}
