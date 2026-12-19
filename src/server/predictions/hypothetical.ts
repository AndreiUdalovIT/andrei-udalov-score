import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import type { SiteCompetitionCode } from '@/lib/config/competitions';
import { championsLeagueDomesticStartSeason } from '@/lib/config/model-predictions';
import { strengthModelOptions } from '@/lib/config/model-strengths';
import type { ExpectedGoals } from '@/lib/model/expected-goals';
import {
  calculateMatchProbabilities,
  type MostLikelyScore,
} from '@/lib/model/match-probabilities';
import type { Outcome } from '@/lib/types/football';

import { footballCacheTags } from '../cache-tags';
import { getCompetitionStrengths } from '../queries/strengths';
import { loadChampionsLeagueDomesticInputs } from './cl-domestic';
import { calculateFixtureForecast } from './fixture-forecast';

export type HypotheticalMatchForecast = {
  modelVersion: string;
  expectedGoals: ExpectedGoals;
  percentages: Readonly<Record<Outcome, number>>;
  favorite: Outcome;
  topScore: MostLikelyScore | null;
};

export type HypotheticalMatchForecasts = Readonly<
  Record<number, HypotheticalMatchForecast | null>
>;

/** Calculate both home/away assignments from the same cutoff and model inputs. */
export async function getHypotheticalMatchForecasts(
  competitionCode: SiteCompetitionCode,
  season: number,
  firstTeamId: number,
  secondTeamId: number,
): Promise<HypotheticalMatchForecasts | null> {
  'use cache';

  cacheLife('minutes');
  cacheTag(
    footballCacheTags.teams,
    footballCacheTags.matches,
    footballCacheTags.competition(competitionCode),
    footballCacheTags.season(competitionCode, season),
  );

  const config = getCompetitionSeasonConfig(competitionCode, season);
  if (!config || firstTeamId === secondTeamId) return null;

  const before = new Date();
  const stage = config.mainStage;
  const championsLeague = competitionCode === 'CL';
  const modelOptions = strengthModelOptions[competitionCode];
  const [strengths, national] = await Promise.all([
    getCompetitionStrengths(
      competitionCode,
      season,
      before,
      championsLeague
        ? { ...modelOptions, allowLowData: true }
        : { ...modelOptions, includeDomesticClubRates: stage === 'REGULAR_SEASON' },
    ),
    championsLeague &&
    season >= championsLeagueDomesticStartSeason &&
    stage === 'LEAGUE_STAGE'
      ? loadChampionsLeagueDomesticInputs(
          season,
          [firstTeamId, secondTeamId],
          before,
        )
      : null,
  ]);

  function forecast(
    homeTeamId: number,
    awayTeamId: number,
  ): HypotheticalMatchForecast | null {
    const result = calculateFixtureForecast({
      competitionCode,
      season,
      stage,
      homeTeamId,
      awayTeamId,
      strengths,
      national,
    });
    if (result === null) return null;

    const { expectedGoals, modelVersion } = result;
    const probabilities = calculateMatchProbabilities(
      expectedGoals.home,
      expectedGoals.away,
      result.modelOptions.distribution,
    );
    if (probabilities === null) return null;

    return {
      modelVersion,
      expectedGoals,
      percentages: probabilities.percentages,
      favorite: probabilities.favorite,
      topScore: probabilities.topScores[0] ?? null,
    };
  }

  return {
    [firstTeamId]: forecast(firstTeamId, secondTeamId),
    [secondTeamId]: forecast(secondTeamId, firstTeamId),
  };
}
