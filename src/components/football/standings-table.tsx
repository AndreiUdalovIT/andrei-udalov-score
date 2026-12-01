'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState } from 'react';

import type { CompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import type { VenueStats } from '@/lib/football/venue-stats';
import { cn } from '@/lib/utils';

import { TeamLogo } from './team-logo';
import { ZONE_COLOR } from './zone-badge';

type StandingRow = VenueStats & {
  position: number;
  team: { name: string; shortName: string; crest: string | null };
};

const statistics = [
  { key: 'playedGames', label: 'И', name: 'Игры' },
  { key: 'won', label: 'В', name: 'Победы' },
  { key: 'draw', label: 'Н', name: 'Ничьи' },
  { key: 'lost', label: 'П', name: 'Поражения' },
  { key: 'goalsFor', label: 'ЗМ', name: 'Забитые мячи' },
  { key: 'goalsAgainst', label: 'ПМ', name: 'Пропущенные мячи' },
  { key: 'goalDifference', label: 'РМ', name: 'Разница мячей' },
  { key: 'points', label: 'О', name: 'Очки' },
] as const;

const columns = [
  { key: 'position', label: '#', name: 'Место' },
  { key: 'team', label: 'Клуб', name: 'Клуб' },
  ...statistics,
] as const;

type Column = (typeof columns)[number]['key'];
type Direction = 'ascending' | 'descending';

export function StandingsTable({
  rows,
  zones,
  caption,
}: {
  rows: readonly StandingRow[];
  zones: CompetitionSeasonConfig['zones'];
  caption: string;
}) {
  const [sort, setSort] = useState<{ column: Column; direction: Direction }>({
    column: 'position',
    direction: 'ascending',
  });

  function changeSort(column: Column) {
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
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className="max-w-full overflow-x-auto rounded-lg border border-border bg-card
        focus-visible:outline-2 focus-visible:outline-ring"
    >
      <table className="w-full border-collapse text-body-sm tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-muted-foreground">
          <tr>
            {columns.map(({ key, label, name }) => {
              const direction = sort.column === key ? sort.direction : undefined;
              const SortIcon = direction === 'ascending' ? ArrowUp : ArrowDown;
              return (
                <th
                  scope="col"
                  key={key}
                  aria-label={name}
                  aria-sort={direction}
                  className="p-0"
                >
                  <button
                    type="button"
                    aria-label={name}
                    title={name}
                    onClick={() => changeSort(key)}
                    className={cn(
                      `flex min-h-11 w-full items-center gap-1 px-2 font-medium
                      hover:text-foreground focus-visible:-outline-offset-2
                      focus-visible:outline-ring`,
                      key === 'team' ? 'text-left' : 'justify-end',
                      direction && 'text-foreground',
                    )}
                  >
                    {label}
                    <SortIcon
                      className={cn('size-3 shrink-0', !direction && 'invisible')}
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
              <tr key={row.teamId} className="border-t border-border">
                <td className="px-2 py-2.5 text-right text-muted-foreground">
                  <span className="flex items-center justify-between gap-1.5">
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
                <th scope="row" className="px-2 py-2.5 text-left font-medium">
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    <TeamLogo src={row.team.crest} name={row.team.name} size={24} />
                    <span title={row.team.name}>{row.team.shortName}</span>
                  </span>
                </th>
                {statistics.map(({ key }) => (
                  <td
                    key={key}
                    className={cn(
                      'px-2 py-2.5 text-right',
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
  );
}
