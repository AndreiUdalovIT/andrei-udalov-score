import 'server-only';

import type { CompetitionCode } from '@/lib/config/competitions';
import {
  championsLeagueClubModelVersion,
  championsLeagueDomesticModelVersion,
  championsLeagueDomesticStartSeason,
  domesticLeagueClubModelVersion,
  predictionModelConfig,
} from '@/lib/config/model-predictions';
import { strengthModelOptions } from '@/lib/config/model-strengths';
import {
  championsLeagueClubStrengthSettings,
  domesticLeagueClubStrengthSettings,
} from '@/lib/model/champions-league/club-strengths';
import { calculateExpectedGoals } from '@/lib/model/expected-goals';

import type { loadCompetitionStrengths } from '../queries/strengths';
import {
  calculateChampionsLeagueGoals,
  type loadChampionsLeagueDomesticInputs,
} from './cl-domestic';

/** Select the calibrated rates and metadata for a pair of clubs in this stage. */
export function calculateFixtureForecast({
  competitionCode,
  season,
  stage,
  homeTeamId,
  awayTeamId,
  strengths,
  national,
}: {
  competitionCode: CompetitionCode;
  season: number;
  stage: string;
  homeTeamId: number | null;
  awayTeamId: number | null;
  strengths: Awaited<ReturnType<typeof loadCompetitionStrengths>>;
  national: Awaited<ReturnType<typeof loadChampionsLeagueDomesticInputs>>;
}) {
  const championsLeague = competitionCode === 'CL';
  const home = strengths?.teams.find((team) => team.teamId === homeTeamId)?.home;
  const away = strengths?.teams.find((team) => team.teamId === awayTeamId)?.away;

  const useDomestic =
    championsLeague &&
    season >= championsLeagueDomesticStartSeason &&
    stage === 'LEAGUE_STAGE';
  const nationalHome =
    useDomestic && homeTeamId !== null
      ? national?.byTeam.get(homeTeamId)
      : undefined;
  const nationalAway =
    useDomestic && awayTeamId !== null
      ? national?.byTeam.get(awayTeamId)
      : undefined;
  const clubRates =
    nationalHome && nationalAway && homeTeamId !== null && awayTeamId !== null
      ? national?.clubRates?.(homeTeamId, awayTeamId)
      : null;

  const cl = championsLeague
    ? calculateChampionsLeagueGoals({
        league: strengths?.league ?? null,
        home: home ?? null,
        away: away ?? null,
        nationalHome,
        nationalAway,
      })
    : null;
  const baseRates = cl
    ? (cl.adjusted ?? cl.baseline)
    : calculateExpectedGoals(strengths?.league ?? null, home ?? null, away ?? null);
  const leagueClubRates =
    stage === 'REGULAR_SEASON' &&
    baseRates?.lowData === false &&
    homeTeamId !== null &&
    awayTeamId !== null
      ? strengths?.domesticClubRates?.(homeTeamId, awayTeamId)
      : null;
  const expectedGoals = clubRates
    ? { ...clubRates, lowData: cl?.adjusted?.lowData ?? true }
    : leagueClubRates
      ? { ...leagueClubRates, lowData: false }
      : baseRates;
  if (expectedGoals === null) return null;

  const modelOptions = {
    strengths: { ...strengthModelOptions[competitionCode] },
    distribution: { ...predictionModelConfig.distribution },
  };

  return {
    expectedGoals,
    modelVersion: clubRates
      ? championsLeagueClubModelVersion
      : cl?.adjusted
        ? championsLeagueDomesticModelVersion
        : leagueClubRates
          ? domesticLeagueClubModelVersion
          : predictionModelConfig.version,
    modelOptions: clubRates
      ? { ...modelOptions, clubStrengths: championsLeagueClubStrengthSettings }
      : leagueClubRates
        ? {
            ...modelOptions,
            domesticClubStrengths: domesticLeagueClubStrengthSettings,
          }
        : modelOptions,
  };
}
