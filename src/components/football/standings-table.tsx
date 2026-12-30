'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { SegmentedControl } from '@/components/common/segmented-control';
import type { CompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import type { VenueStats } from '@/lib/football/venue-stats';
import { cn } from '@/lib/utils';

import { FavoriteTeamMark } from './favorite-team-mark';
import { TeamLogo } from './team-logo';
import { ZONE_COLOR } from './zone-badge';

type StandingRow = VenueStats & {
  position: number;
  team: { name: string; shortName: string; crest: string | null };
};

const statistics = [
  { key: 'playedGames', label: 'И', name: 'Игры', compact: true },
  { key: 'won', label: 'В', name: 'Победы', compact: false },
  { key: 'draw', label: 'Н', name: 'Ничьи', compact: false },
  { key: 'lost', label: 'П', name: 'Поражения', compact: false },
  { key: 'goalsFor', label: 'ЗМ', name: 'Забитые мячи', compact: false },
  { key: 'goalsAgainst', label: 'ПМ', name: 'Пропущенные мячи', compact: false },
  { key: 'goalDifference', label: 'РМ', name: 'Разница мячей', compact: true },
  { key: 'points', label: 'О', name: 'Очки', compact: true },
] as const;

const columns = [
  { key: 'position', label: '#', name: 'Место', compact: true },
  { key: 'team', label: 'Клуб', name: 'Клуб', compact: true },
  ...statistics,
] as const;

const viewOptions = [
  { value: 'compact', label: 'Кратко' },
  { value: 'full', label: 'Все колонки' },
] as const;

type Column = (typeof columns)[number]['key'];
type Direction = 'ascending' | 'descending';
type View = (typeof viewOptions)[number]['value'];

const initialSort = { column: 'position', direction: 'ascending' } as const;
const positionColumn = 'sticky left-0 z-10 w-10 bg-card sm:static sm:w-12';
const statisticColumn = 'w-10 sm:w-12 lg:w-14';
const bodyCell = 'border-t border-border px-2 py-2.5';
const favoriteStickyCell =
  'group-has-[[data-favorite-team]]/standing:bg-[linear-gradient(var(--primary-soft),var(--primary-soft))]';

function isDetailedColumn(column: Column) {
  return statistics.some(({ key, compact }) => key === column && !compact);
}

export function StandingsTable({
  rows,
  zones,
  caption,
}: {
  rows: readonly StandingRow[];
  zones: CompetitionSeasonConfig['zones'];
  caption: string;
}) {
  const [sort, setSort] = useState<{ column: Column; direction: Direction }>(
    initialSort,
  );
  const [view, setView] = useState<View>('compact');
  const full = view === 'full';
  const clubColumn = cn(
    'sticky left-10 z-10 bg-card sm:static',
    full && 'w-36 border-r border-border sm:w-auto sm:border-r-0',
  );
  const detailedColumn = full ? undefined : 'hidden sm:table-cell';

  function changeView(next: View) {
    setView(next);
    if (next === 'compact' && isDetailedColumn(sort.column)) setSort(initialSort);
  }

  function changeSort(column: Column) {
    // Preserve the active column if the viewport becomes narrow after a desktop sort.
    if (isDetailedColumn(column)) setView('full');

    setSort((previous) => {
      if (previous.column === column) {
        return {
          column,
          direction: previous.direction === 'ascending' ? 'descending' : 'ascending',
        };
      }
      return {
        column,
        direction:
          column === 'position' || column === 'team' ? 'ascending' : 'descending',
      };
    });
  }

  const sortedRows = rows.toSorted((a, b) => {
    const byColumn =
      sort.column === 'team'
        ? a.team.shortName.localeCompare(b.team.shortName, 'ru')
        : a[sort.column] - b[sort.column];
    return (
      (sort.direction === 'ascending' ? byColumn : -byColumn) ||
      a.position - b.position ||
      a.teamId - b.teamId
    );
  });

  return (
    <div className="space-y-2">
      <SegmentedControl
        className="sm:hidden"
        label="Колонки таблицы"
        options={viewOptions}
        value={view}
        onChange={changeView}
      />
      <div
        role="region"
        aria-label={caption}
        tabIndex={0}
        className="isolate max-w-full overflow-x-auto overscroll-x-contain rounded-lg
          border border-border bg-card focus-visible:outline-2
          focus-visible:outline-ring"
      >
        <table
          className={cn(
            `w-full table-fixed border-separate border-spacing-0 text-body-sm
            tabular-nums`,
            full && 'min-w-126 sm:min-w-0',
          )}
        >
          <caption className="sr-only">{caption}</caption>
          <thead className="text-muted-foreground">
            <tr>
              {columns.map(({ key, label, name, compact }) => {
                const isStatistic = key !== 'position' && key !== 'team';
                const direction = sort.column === key ? sort.direction : undefined;
                const SortIcon = direction === 'ascending' ? ArrowUp : ArrowDown;
                return (
                  <th
                    scope="col"
                    key={key}
                    aria-label={name}
                    aria-sort={direction}
                    className={cn(
                      'p-0',
                      key === 'position'
                        ? positionColumn
                        : key === 'team'
                          ? clubColumn
                          : statisticColumn,
                      !compact && detailedColumn,
                    )}
                  >
                    <button
                      type="button"
                      aria-label={isStatistic ? `${label} — ${name}` : name}
                      title={name}
                      onClick={() => changeSort(key)}
                      className={cn(
                        `flex min-h-11 w-full items-center gap-0.5 px-1 font-medium
                        hover:text-foreground focus-visible:-outline-offset-2
                        focus-visible:outline-ring sm:gap-1 sm:px-2`,
                        isStatistic && 'relative justify-center',
                        key === 'position' && 'justify-end',
                        key === 'team' && 'text-left',
                        direction && 'text-foreground',
                      )}
                    >
                      {label}
                      <SortIcon
                        className={cn(
                          isStatistic
                            ? `absolute right-0.5 size-2 sm:size-2.5 lg:right-1
                              lg:size-3`
                            : 'size-2.5 shrink-0 sm:size-3',
                          !direction && 'invisible',
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => {
              const zone = zones.find(
                ({ from, to }) => from <= row.position && row.position <= to,
              );
              return (
                <tr
                  key={row.teamId}
                  className="group/standing
                    has-[[data-favorite-team]]:bg-primary-soft"
                >
                  <td
                    className={cn(
                      bodyCell,
                      positionColumn,
                      favoriteStickyCell,
                      'text-right text-muted-foreground',
                    )}
                  >
                    <span className="flex items-center justify-between gap-1">
                      <span
                        className={cn(
                          'h-5 w-0.75 shrink-0 rounded-full',
                          zone && ZONE_COLOR[zone.zone],
                        )}
                        title={zone?.label}
                        aria-hidden="true"
                      />
                      {row.position}
                      {zone && <span className="sr-only">{zone.label}</span>}
                    </span>
                  </td>
                  <th
                    scope="row"
                    className={cn(
                      bodyCell,
                      clubColumn,
                      favoriteStickyCell,
                      'text-left font-medium',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-1">
                      <Link
                        href={`/teams/${row.teamId}`}
                        prefetch={false}
                        aria-label={row.team.name}
                        className="flex min-w-0 items-center gap-2 rounded-sm
                          hover:underline focus-visible:outline-2
                          focus-visible:outline-ring"
                      >
                        <TeamLogo
                          src={row.team.crest}
                          name={row.team.name}
                          size={24}
                        />
                        <span
                          className="line-clamp-2 min-w-0 wrap-break-word"
                          title={row.team.name}
                        >
                          {row.team.shortName}
                        </span>
                      </Link>
                      <FavoriteTeamMark teamId={row.teamId} />
                    </div>
                  </th>
                  {statistics.map(({ key, compact }) => (
                    <td
                      key={key}
                      className={cn(
                        bodyCell,
                        'text-center',
                        !compact && detailedColumn,
                        key === 'points' && 'font-semibold',
                      )}
                    >
                      {key === 'goalDifference' && row.goalDifference > 0 ? '+' : ''}
                      {row[key]}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
