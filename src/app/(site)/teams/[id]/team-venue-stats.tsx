import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import type { SiteCompetitionCode } from '@/lib/config/competitions';
import type { VenueStats } from '@/lib/football/venue-stats';
import { getCompetitionVenueStats } from '@/server/queries/venue-stats';

const statistics = [
  { key: 'playedGames', label: 'Матчи' },
  { key: 'won', label: 'Победы' },
  { key: 'draw', label: 'Ничьи' },
  { key: 'lost', label: 'Поражения' },
  { key: 'goalsFor', label: 'Забитые голы' },
  { key: 'goalsAgainst', label: 'Пропущенные голы' },
  { key: 'points', label: 'Очки' },
  { key: 'pointsPerGame', label: 'Очки за матч' },
] as const;

const pointsFormat = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function statisticValue(
  stats: VenueStats | undefined,
  key: (typeof statistics)[number]['key'],
) {
  if (!stats) return '—';
  if (key !== 'pointsPerGame') return stats[key];
  return stats.playedGames === 0
    ? '—'
    : pointsFormat.format(stats.points / stats.playedGames);
}

export async function TeamVenueStats({
  teamId,
  code,
  season,
}: {
  teamId: number;
  code: SiteCompetitionCode;
  season: number;
}) {
  let home;
  let away;
  try {
    const [homeRows, awayRows] = await Promise.all([
      getCompetitionVenueStats(code, season, 'home'),
      getCompetitionVenueStats(code, season, 'away'),
    ]);
    home = homeRows?.find((row) => row.teamId === teamId);
    away = awayRows?.find((row) => row.teamId === teamId);
  } catch (error) {
    unstable_rethrow(error);
    console.error('team venue statistics could not be loaded');
    return <ErrorState title="Не удалось загрузить результаты дома и в гостях" />;
  }

  if (!home?.playedGames && !away?.playedGames) {
    return <EmptyState title="Пока нет завершённых матчей для расчёта" />;
  }

  return (
    <>
      <p className="text-body-sm text-muted-foreground">
        Завершённые матчи основного этапа. Очки рассчитаны по счёту за 90 минут без
        учёта штрафов.
      </p>
      <div className="rounded-lg border border-border bg-card">
        <table className="w-full table-fixed text-body-sm tabular-nums">
          <caption className="sr-only">Результаты команды дома и в гостях</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="w-1/2 px-3 py-2.5 text-left font-medium">
                Показатель
              </th>
              <th scope="col" className="px-2 py-2.5 text-center font-medium">
                Дома
              </th>
              <th scope="col" className="px-2 py-2.5 text-center font-medium">
                В гостях
              </th>
            </tr>
          </thead>
          <tbody>
            {statistics.map(({ key, label }) => (
              <tr key={key} className="border-t border-border">
                <th scope="row" className="px-3 py-2 text-left font-medium">
                  {label}
                </th>
                <td className="px-2 py-2 text-center">
                  {statisticValue(home, key)}
                </td>
                <td className="px-2 py-2 text-center">
                  {statisticValue(away, key)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
