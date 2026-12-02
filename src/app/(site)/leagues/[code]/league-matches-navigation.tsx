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

type MatchOption = { value: string; label: string };

export type LeagueMatchPeriod = {
  selected: string;
  options: MatchOption[];
};

const views: readonly SegmentOption<LeagueMatchView>[] = [
  { value: 'rounds', label: 'По турам' },
  { value: 'dates', label: 'По датам' },
];

const matchSelectContent = {
  position: 'popper',
  align: 'start',
  showScrollButtons: false,
  className: 'max-h-[min(15rem,var(--radix-select-content-available-height))]',
} as const;

export function LeagueMatchesNavigation({
  slug,
  view,
  period,
  team,
  teams,
}: {
  slug: string;
  view: LeagueMatchView;
  period: LeagueMatchPeriod | null;
  team: string | null;
  teams: MatchOption[];
}) {
  const router = useRouter();
  const byDates = view === 'dates';
  const index =
    period?.options.findIndex(({ value }) => value === period.selected) ?? -1;
  const previous = period?.options[index - 1];
  const next = period?.options[index + 1];

  function openMatches(
    nextView: LeagueMatchView,
    nextPeriod?: string,
    nextTeam = team,
  ) {
    const query = new URLSearchParams({ tab: 'matches' });
    if (nextView === 'dates') query.set('view', 'dates');
    if (nextPeriod) query.set(nextView === 'dates' ? 'week' : 'round', nextPeriod);
    if (nextTeam !== null) query.set('team', nextTeam);
    router.push(`/leagues/${slug}?${query}`, { scroll: false });
  }

  function openPeriod(value: string) {
    openMatches(view, value);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl
        label="Просмотр матчей"
        options={views}
        value={view}
        onChange={(value) => openMatches(value)}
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
            <SelectContent {...matchSelectContent}>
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
      {teams.length > 0 && (
        <Select
          value={team ?? 'all'}
          onValueChange={(value) =>
            openMatches(view, period?.selected, value === 'all' ? null : value)
          }
        >
          <SelectTrigger aria-label="Команда" className="min-h-11 w-44 max-w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent {...matchSelectContent}>
            <SelectItem value="all">Все команды</SelectItem>
            {teams.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
