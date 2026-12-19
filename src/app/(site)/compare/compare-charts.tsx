import { unstable_rethrow } from 'next/navigation';

import { LeagueTrendChart } from '@/app/(site)/leagues/[code]/league-trend-chart';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import {
  competitionConfig,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import { buildStandingsTrendSeries } from '@/lib/football/standings-trend';
import { getCompetitionSeasons } from '@/server/queries/competitions';
import { getCompetitionMatches } from '@/server/queries/matches';
import { getCompetitionStandingsHistory } from '@/server/queries/standings-history';

import {
  selectCompareStatCompetitions,
  type CompareTeam,
} from './compare-selection';
import { calculateComparePointsPace } from './compare-season-metrics';

async function loadPointsPace(team: CompareTeam, code: SiteCompetitionCode | null) {
  const name = code
    ? `${team.shortName} · ${competitionConfig[code].label}`
    : team.shortName;
  const chartTeam = { id: team.id, name };
  if (!code) return { team: chartTeam, values: [] };

  const [season] = await getCompetitionSeasons(code);
  const config =
    season === undefined ? null : getCompetitionSeasonConfig(code, season);
  if (!config || season === undefined) return { team: chartTeam, values: [] };

  const matches = await getCompetitionMatches(code, season);
  return {
    team: chartTeam,
    values: calculateComparePointsPace(team.id, config.mainStage, matches),
  };
}

async function loadCompareCharts(teamA: CompareTeam, teamB: CompareTeam) {
  const [codeA, codeB] = selectCompareStatCompetitions(
    teamA.competitions,
    teamB.competitions,
  );
  if (codeA && codeA === codeB) {
    const [season] = await getCompetitionSeasons(codeA);
    const config =
      season === undefined ? null : getCompetitionSeasonConfig(codeA, season);
    if (!config || season === undefined) return null;

    const history = await getCompetitionStandingsHistory(codeA, season);
    return {
      kind: 'standings' as const,
      series: buildStandingsTrendSeries(history, [
        { id: teamA.id, name: teamA.shortName },
        { id: teamB.id, name: teamB.shortName },
      ]),
      teamCount: config.teamCount,
      gaps: history.coverage?.gaps,
      description: `${competitionConfig[codeA].label} · ${season}/${String(season + 1).slice(-2)}`,
    };
  }

  return {
    kind: 'match-pace' as const,
    series: await Promise.all([
      loadPointsPace(teamA, codeA),
      loadPointsPace(teamB, codeB),
    ]),
  };
}

export async function CompareCharts({
  teamA,
  teamB,
}: {
  teamA: CompareTeam;
  teamB: CompareTeam;
}) {
  let data;
  try {
    data = await loadCompareCharts(teamA, teamB);
  } catch (error) {
    unstable_rethrow(error);
    console.error('compare charts could not be loaded');
    return <ErrorState title="Не удалось загрузить сравнительные графики" />;
  }

  if (!data) return <EmptyState title="История таблицы за этот сезон недоступна" />;

  if (data.kind === 'standings') {
    return (
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
        <LeagueTrendChart
          series={data.series}
          teamCount={data.teamCount}
          gaps={data.gaps}
          fixedMetric="position"
          title="Место по турам"
          description={data.description}
        />
        <LeagueTrendChart
          series={data.series}
          teamCount={data.teamCount}
          gaps={data.gaps}
          fixedMetric="points"
          title="Очки нарастающим итогом"
          description={data.description}
        />
      </div>
    );
  }

  return (
    <LeagueTrendChart
      kind="match-pace"
      series={data.series}
      title="Очки за матч нарастающим итогом"
      description="Средние очки после каждого сыгранного матча основного этапа текущего сезона. Очки по результатам за 90 минут без учёта штрафов."
    />
  );
}
