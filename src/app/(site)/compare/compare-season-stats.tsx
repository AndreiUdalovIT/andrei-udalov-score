import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { ResultBadge } from '@/components/football/result-badge';
import { TeamLogo } from '@/components/football/team-logo';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import {
  competitionConfig,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import { cn } from '@/lib/utils';
import { getCompetitionSeasons } from '@/server/queries/competitions';
import { getCompetitionMatches } from '@/server/queries/matches';
import { getCompetitionStandings } from '@/server/queries/standings';

import {
  selectCompareStatCompetitions,
  type CompareTeam,
} from './compare-selection';
import { calculateCompareSeasonMetrics } from './compare-season-metrics';

async function loadStats(team: CompareTeam, code: SiteCompetitionCode | null) {
  if (!code) return null;
  const [season] = await getCompetitionSeasons(code);
  if (season === undefined) return null;
  const config = getCompetitionSeasonConfig(code, season);
  if (!config) return null;

  const [matches, standings] = await Promise.all([
    getCompetitionMatches(code, season),
    getCompetitionStandings(code, season),
  ]);
  const standing = standings.find(
    (row) =>
      row.teamId === team.id &&
      (row.stage === config.mainStage || row.stage === null),
  );
  return {
    code,
    season,
    position: standing?.position ?? null,
    ...calculateCompareSeasonMetrics(team.id, config.mainStage, matches),
  };
}

type SeasonStats = Awaited<ReturnType<typeof loadStats>>;
type NumericMetric = Exclude<
  keyof NonNullable<SeasonStats>,
  'code' | 'season' | 'form'
>;

const metrics: readonly {
  key: NumericMetric;
  label: string;
  format: 'integer' | 'decimal' | 'percent';
  direction: -1 | 0 | 1;
  scale?: 'max' | number;
}[] = [
  { key: 'position', label: 'Место', format: 'integer', direction: -1 },
  { key: 'playedGames', label: 'Матчи', format: 'integer', direction: 0 },
  { key: 'points', label: 'Очки', format: 'integer', direction: 1 },
  {
    key: 'pointsPerGame',
    label: 'Очки за матч',
    format: 'decimal',
    direction: 1,
    scale: 3,
  },
  {
    key: 'goalsForPerGame',
    label: 'Забито за матч',
    format: 'decimal',
    direction: 1,
    scale: 'max',
  },
  {
    key: 'goalsAgainstPerGame',
    label: 'Пропущено за матч',
    format: 'decimal',
    direction: -1,
    scale: 'max',
  },
  {
    key: 'cleanSheets',
    label: 'Сухие матчи',
    format: 'percent',
    direction: 1,
    scale: 1,
  },
  {
    key: 'bothScored',
    label: 'Обе забили',
    format: 'percent',
    direction: 0,
    scale: 1,
  },
  {
    key: 'over25',
    label: 'Тотал больше 2,5',
    format: 'percent',
    direction: 0,
    scale: 1,
  },
];

const decimal = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 0,
});

function formatValue(
  value: number | null,
  format: (typeof metrics)[number]['format'],
) {
  if (value === null) return '—';
  if (format === 'decimal') return decimal.format(value);
  if (format === 'percent') return percent.format(value);
  return String(value);
}

function StatsCell({
  value,
  side,
  scale,
  better,
  format,
}: {
  value: number | null;
  side: 'a' | 'b';
  scale?: number;
  better: boolean;
  format: (typeof metrics)[number]['format'];
}) {
  return (
    <td
      className={cn(
        'px-2 py-2 align-middle sm:px-4',
        side === 'a' ? 'text-right' : 'text-left',
      )}
    >
      <div className={cn('tabular-nums', better && 'font-bold')}>
        {formatValue(value, format)}
      </div>
      {scale !== undefined && value !== null && (
        <div
          aria-hidden="true"
          className={cn(
            'mt-1 flex h-1.5 rounded-full bg-muted',
            side === 'a' && 'justify-end',
          )}
        >
          <span
            className={cn('rounded-full', side === 'a' ? 'bg-team-a' : 'bg-team-b')}
            style={{ width: `${Math.min(100, (value / scale) * 100)}%` }}
          />
        </div>
      )}
    </td>
  );
}

export async function CompareSeasonStats({
  teamA,
  teamB,
}: {
  teamA: CompareTeam;
  teamB: CompareTeam;
}) {
  let a: SeasonStats;
  let b: SeasonStats;
  try {
    const [codeA, codeB] = selectCompareStatCompetitions(
      teamA.competitions,
      teamB.competitions,
    );
    [a, b] = await Promise.all([loadStats(teamA, codeA), loadStats(teamB, codeB)]);
  } catch (error) {
    unstable_rethrow(error);
    console.error('compare season statistics could not be loaded');
    return <ErrorState title="Не удалось загрузить показатели сезона" />;
  }

  if (!a && !b) return <EmptyState title="Показатели сезона недоступны" />;

  const sameCompetition = Boolean(
    a && b && a.code === b.code && a.season === b.season,
  );
  return (
    <section
      aria-labelledby="compare-stats-heading"
      className="min-w-0 overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className="space-y-1 p-4 sm:px-6">
        <h2 id="compare-stats-heading" className="text-h2 font-semibold">
          Показатели сезона
        </h2>
        <p className="text-body-sm text-muted-foreground">
          Место из официальной таблицы. Остальные показатели по завершённым матчам
          основного этапа за 90 минут. Очки без учёта штрафов. Жирным выделено лучшее
          значение.
        </p>
        {!sameCompetition && (
          <p className="text-body-sm text-muted-foreground">
            Показатели каждой команды в её турнире. Для сравнения используем средние
            за матч.
          </p>
        )}
      </div>
      <table className="w-full table-fixed text-body-sm tabular-nums">
        <caption className="sr-only">Сравнение показателей сезона</caption>
        <colgroup>
          <col />
          <col className="w-[36%]" />
          <col />
        </colgroup>
        <thead className="border-t border-border">
          <tr>
            {([teamA, null, teamB] as const).map((team, index) => {
              if (!team)
                return (
                  <th
                    key="metric"
                    scope="col"
                    className="text-caption text-muted-foreground"
                  >
                    Показатель
                  </th>
                );
              const first = index === 0;
              const stats = first ? a : b;
              return (
                <th
                  key={team.id}
                  scope="col"
                  className={cn(
                    'px-2 py-3 sm:px-4',
                    first ? 'text-right' : 'text-left',
                  )}
                >
                  <div
                    className={cn(
                      'flex flex-wrap items-center gap-1.5',
                      first && 'justify-end',
                    )}
                  >
                    <TeamLogo src={team.crest} name={team.name} size={20} />
                    <span
                      className={cn(
                        'size-2 shrink-0 rounded-sm',
                        first ? 'bg-team-a' : 'bg-team-b',
                      )}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 wrap-anywhere">{team.shortName}</span>
                  </div>
                  <span
                    className="mt-1 block text-caption font-normal
                      text-muted-foreground"
                  >
                    {stats
                      ? `${competitionConfig[stats.code].label} · ${stats.season}/${String(stats.season + 1).slice(-2)}`
                      : 'Нет данных'}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {metrics.map(({ key, label, format, direction, scale }) => {
            const left = a?.[key] ?? null;
            const right = b?.[key] ?? null;
            const comparable =
              left !== null &&
              right !== null &&
              (key !== 'position' || sameCompetition) &&
              (key !== 'points' ||
                (sameCompetition && a?.playedGames === b?.playedGames));
            const delta =
              comparable && formatValue(left, format) !== formatValue(right, format)
                ? (left - right) * direction
                : 0;
            const maximum =
              scale === 'max' ? Math.max(1, left ?? 0, right ?? 0) : scale;
            return (
              <tr key={key} className="border-t border-border">
                <StatsCell
                  value={left}
                  side="a"
                  scale={maximum}
                  better={delta > 0}
                  format={format}
                />
                <th
                  scope="row"
                  className="px-1 py-2 text-center text-caption font-medium
                    text-muted-foreground"
                >
                  {label}
                </th>
                <StatsCell
                  value={right}
                  side="b"
                  scale={maximum}
                  better={delta < 0}
                  format={format}
                />
              </tr>
            );
          })}
          <tr className="border-t border-border">
            <td className="px-2 py-3 sm:px-4">
              <div className="flex flex-wrap justify-end gap-1">
                {a?.form.length
                  ? a.form.map(({ id, result }) => (
                      <ResultBadge
                        key={id}
                        result={result}
                        className="size-4 sm:size-5"
                      />
                    ))
                  : '—'}
              </div>
            </td>
            <th
              scope="row"
              className="px-1 py-3 text-center text-caption font-medium
                text-muted-foreground"
            >
              Форма, 5 матчей
            </th>
            <td className="px-2 py-3 sm:px-4">
              <div className="flex flex-wrap gap-1">
                {b?.form.length
                  ? b.form.map(({ id, result }) => (
                      <ResultBadge
                        key={id}
                        result={result}
                        className="size-4 sm:size-5"
                      />
                    ))
                  : '—'}
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}
