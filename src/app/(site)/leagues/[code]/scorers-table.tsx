'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { FavoriteTeamMark } from '@/components/football/favorite-team-mark';
import { TeamLogo } from '@/components/football/team-logo';

type ScorerRow = {
  playerId: number;
  playerName: string;
  playedMatches: number;
  goals: number;
  assists: number | null;
  penalties: number | null;
  team: { id: number; name: string; shortName: string; crest: string | null };
};

const columns = [
  { key: 'playedMatches', label: 'Игры', name: 'Сыгранные матчи' },
  { key: 'goals', label: 'Голы', name: 'Голы' },
  { key: 'assists', label: 'ГП', name: 'Голевые передачи' },
  { key: 'penalties', label: 'Пен.', name: 'Голы с пенальти' },
] as const;

type Column = (typeof columns)[number]['key'];

export function ScorersTable({
  rows,
  seasonLabel,
}: {
  rows: readonly ScorerRow[];
  seasonLabel: string;
}) {
  const [sort, setSort] = useState<{
    column: Column;
    direction: 'ascending' | 'descending';
  }>({
    column: 'goals',
    direction: 'descending',
  });

  function changeSort(column: Column) {
    setSort((previous) => ({
      column,
      direction:
        previous.column === column && previous.direction === 'descending'
          ? 'ascending'
          : 'descending',
    }));
  }

  // The query provides the default goals/name order, also used to break ties.
  const sortedRows = rows.toSorted((a, b) => {
    const first = a[sort.column];
    const second = b[sort.column];
    if (first === null) return second === null ? 0 : 1;
    if (second === null) return -1;
    return sort.direction === 'ascending' ? first - second : second - first;
  });
  const hasUnknownStats = rows.some(
    ({ assists, penalties }) => assists === null || penalties === null,
  );

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <table className="w-full table-fixed text-body-sm tabular-nums">
          <caption className="sr-only">Бомбардиры сезона {seasonLabel}</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th
                scope="col"
                aria-label="Номер строки"
                className="w-7 text-center text-caption font-medium sm:w-9"
              >
                №
              </th>
              <th scope="col" className="px-1 text-left font-medium sm:px-3">
                Игрок и клуб
              </th>
              {columns.map(({ key, label, name }) => {
                const direction = sort.column === key ? sort.direction : undefined;
                const SortIcon = direction === 'ascending' ? ArrowUp : ArrowDown;
                return (
                  <th
                    scope="col"
                    key={key}
                    aria-label={name}
                    aria-sort={direction}
                    className="w-9 p-0 sm:w-16"
                  >
                    <button
                      type="button"
                      aria-label={name}
                      title={name}
                      onClick={() => changeSort(key)}
                      className="relative flex min-h-11 w-full items-center
                        justify-center px-1 text-caption font-medium
                        hover:text-foreground focus-visible:-outline-offset-2
                        focus-visible:outline-ring sm:text-body-sm"
                    >
                      {label}
                      {direction && (
                        <SortIcon
                          className="absolute bottom-1 left-1/2 size-2
                            -translate-x-1/2 text-foreground sm:right-1
                            sm:bottom-auto sm:left-auto sm:size-3 sm:translate-x-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row, index) => (
              <tr
                key={row.playerId}
                className="border-t border-border
                  has-[[data-favorite-team]]:bg-primary-soft"
              >
                <td
                  className="pt-2.5 text-center align-top text-caption
                    text-muted-foreground lg:pt-2 lg:text-body-sm"
                >
                  {index + 1}
                </td>
                <th scope="row" className="px-1 py-2 text-left font-medium sm:px-3">
                  <span className="block wrap-break-word">{row.playerName}</span>
                  <Link
                    href={`/teams/${row.team.id}`}
                    prefetch={false}
                    className="mt-0.5 inline-flex min-h-6 max-w-full items-center
                      gap-1.5 rounded-sm text-caption font-normal
                      text-muted-foreground hover:text-foreground hover:underline
                      focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <TeamLogo src={row.team.crest} name={row.team.name} size={20} />
                    <span className="min-w-0 wrap-break-word">
                      {row.team.shortName}
                    </span>
                    <FavoriteTeamMark teamId={row.team.id} />
                  </Link>
                </th>
                {columns.map(({ key }) => (
                  <td
                    key={key}
                    className={
                      key === 'goals' ? 'text-center font-semibold' : 'text-center'
                    }
                  >
                    {row[key] ?? (
                      <>
                        <span className="text-muted-foreground" aria-hidden="true">
                          —
                        </span>
                        <span className="sr-only">Нет данных</span>
                      </>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hasUnknownStats && (
        <p className="text-caption text-muted-foreground">
          Прочерк означает, что данных нет.
        </p>
      )}
    </div>
  );
}
