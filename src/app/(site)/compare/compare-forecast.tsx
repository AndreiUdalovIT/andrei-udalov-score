import { unstable_rethrow } from 'next/navigation';

import { ErrorState } from '@/components/common/error-state';
import {
  getHypotheticalMatchForecasts,
  type HypotheticalMatchForecasts,
} from '@/server/predictions/hypothetical';
import { getCompetitionSeasons } from '@/server/queries/competitions';

import { CompareForecastPanel } from './compare-forecast-panel';
import { selectCompareCompetition, type CompareTeam } from './compare-selection';

export async function CompareForecast({
  teamA,
  teamB,
}: {
  teamA: CompareTeam;
  teamB: CompareTeam;
}) {
  const competition = selectCompareCompetition(
    teamA.competitions,
    teamB.competitions,
  );
  let forecasts: HypotheticalMatchForecasts | null = null;
  try {
    if (competition) {
      const [season] = await getCompetitionSeasons(competition);
      if (season !== undefined) {
        forecasts = await getHypotheticalMatchForecasts(
          competition,
          season,
          Math.min(teamA.id, teamB.id),
          Math.max(teamA.id, teamB.id),
        );
      }
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error('hypothetical match forecast could not be loaded');
    return <ErrorState title="Не удалось рассчитать прогноз" />;
  }

  return (
    <CompareForecastPanel
      teamA={teamA}
      teamB={teamB}
      competition={competition}
      forecasts={forecasts}
    />
  );
}
