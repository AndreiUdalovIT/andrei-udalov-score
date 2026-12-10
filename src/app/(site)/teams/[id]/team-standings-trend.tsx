import { unstable_rethrow } from 'next/navigation';

import { LeagueTrendChart } from '@/app/(site)/leagues/[code]/league-trend-chart';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import type { SiteCompetitionCode } from '@/lib/config/competitions';
import {
  buildStandingsPaceReferences,
  buildStandingsTrendSeries,
} from '@/lib/football/standings-trend';
import { getCompetitionStandingsHistory } from '@/server/queries/standings-history';

export async function TeamStandingsTrend({
  teamId,
  teamName,
  code,
  season,
}: {
  teamId: number;
  teamName: string;
  code: SiteCompetitionCode;
  season: number;
}) {
  const config = getCompetitionSeasonConfig(code, season);
  if (!config)
    return <EmptyState title="История таблицы за этот сезон недоступна" />;

  let history;
  try {
    history = await getCompetitionStandingsHistory(code, season);
  } catch (error) {
    unstable_rethrow(error);
    console.error('team standings history could not be loaded');
    return <ErrorState title="Не удалось загрузить историю таблицы" />;
  }

  const series = buildStandingsTrendSeries(history, [
    { id: teamId, name: teamName },
  ]);
  if (!series[0]?.rounds.some((point) => point !== null)) {
    return <EmptyState title="Для команды пока нет снимков таблицы по турам" />;
  }

  const referencePlace = code === 'CL' ? 8 : 4;
  const paceReferences = buildStandingsPaceReferences(
    history.snapshots.at(-1)?.rows ?? [],
    referencePlace,
  );

  return (
    <LeagueTrendChart
      series={series}
      teamCount={config.teamCount}
      gaps={history.coverage?.gaps}
      showGoalMetrics={false}
      paceReferences={paceReferences}
    />
  );
}
