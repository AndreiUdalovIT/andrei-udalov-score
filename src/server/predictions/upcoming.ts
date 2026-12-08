import 'server-only';

import { and, asc, eq, gt, inArray, lt, ne } from 'drizzle-orm';

import {
  siteCompetitionCodes,
  type CompetitionCode,
} from '@/lib/config/competitions';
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

import { db } from '../db/client';
import { competitions, matches } from '../db/schema';
import { loadCompetitionStrengths } from '../queries/strengths';
import {
  calculateChampionsLeagueGoals,
  loadChampionsLeagueDomesticInputs,
} from './cl-domestic';
import { publishPrediction } from './publish';

type UpcomingPredictionWindow = {
  dataCutoff: Date;
  until: Date;
  signal?: AbortSignal;
};

async function loadUpcomingFixtures(
  competitionCode: CompetitionCode,
  season: number,
  dataCutoff: Date,
  until: Date,
) {
  try {
    return await db
      .select({
        id: matches.id,
        stage: matches.stage,
        status: matches.status,
        utcDate: matches.utcDate,
        homeTeamId: matches.homeTeamId,
        awayTeamId: matches.awayTeamId,
      })
      .from(matches)
      .innerJoin(competitions, eq(matches.competitionId, competitions.id))
      .where(
        and(
          eq(competitions.code, competitionCode),
          eq(matches.season, season),
          inArray(matches.status, ['SCHEDULED', 'TIMED']),
          gt(matches.utcDate, dataCutoff),
          lt(matches.utcDate, until),
          ne(matches.homeTeamId, matches.awayTeamId),
        ),
      )
      .orderBy(asc(matches.utcDate), asc(matches.id));
  } catch {
    // Driver errors may contain connection details or query parameters.
    throw new Error('upcoming fixtures could not be loaded');
  }
}

/**
 * Use one input cutoff for the supplied competition, season and open window.
 * Reusing that cutoff makes retries preserve already published fixture snapshots.
 * Publication rechecks the fixture and deadline against the current database row.
 */
export async function publishUpcomingPredictions(
  competitionCode: CompetitionCode,
  season: number,
  window: Readonly<UpcomingPredictionWindow>,
) {
  const dataCutoff = new Date(window.dataCutoff.getTime());
  const until = new Date(window.until.getTime());
  const { signal } = window;
  if (
    !Number.isFinite(dataCutoff.getTime()) ||
    !Number.isFinite(until.getTime()) ||
    dataCutoff.getTime() >= until.getTime() ||
    dataCutoff.getTime() > Date.now()
  ) {
    throw new RangeError('invalid prediction window');
  }
  signal?.throwIfAborted();

  const modelOptions = {
    strengths: { ...strengthModelOptions[competitionCode] },
    distribution: { ...predictionModelConfig.distribution },
  };
  const fixtures = await loadUpcomingFixtures(
    competitionCode,
    season,
    dataCutoff,
    until,
  );
  signal?.throwIfAborted();
  if (fixtures.length === 0) {
    return { fixtureCount: 0, publishedCount: 0, skippedCount: 0 };
  }

  const championsLeague = competitionCode === 'CL';
  const domesticTeamIds =
    championsLeague && season >= championsLeagueDomesticStartSeason
      ? [
          ...new Set(
            fixtures
              .filter((fixture) => fixture.stage === 'LEAGUE_STAGE')
              .flatMap((fixture) => [fixture.homeTeamId, fixture.awayTeamId])
              .filter((id) => id !== null),
          ),
        ]
      : [];
  const [strengths, national] = await Promise.all([
    loadCompetitionStrengths(
      competitionCode,
      season,
      dataCutoff,
      championsLeague
        ? { ...modelOptions.strengths, allowLowData: true }
        : {
            ...modelOptions.strengths,
            includeDomesticClubRates: fixtures.some(
              ({ stage }) => stage === 'REGULAR_SEASON',
            ),
          },
    ),
    loadChampionsLeagueDomesticInputs(season, domesticTeamIds, dataCutoff),
  ]);
  signal?.throwIfAborted();

  let publishedCount = 0;
  for (const { stage, ...fixture } of fixtures) {
    signal?.throwIfAborted();
    const home = strengths?.teams.find(
      (team) => team.teamId === fixture.homeTeamId,
    )?.home;
    const away = strengths?.teams.find(
      (team) => team.teamId === fixture.awayTeamId,
    )?.away;

    const useDomestic =
      championsLeague &&
      season >= championsLeagueDomesticStartSeason &&
      stage === 'LEAGUE_STAGE';
    const nationalHome =
      useDomestic && fixture.homeTeamId !== null
        ? national?.byTeam.get(fixture.homeTeamId)
        : undefined;
    const nationalAway =
      useDomestic && fixture.awayTeamId !== null
        ? national?.byTeam.get(fixture.awayTeamId)
        : undefined;
    const clubRates =
      nationalHome &&
      nationalAway &&
      fixture.homeTeamId !== null &&
      fixture.awayTeamId !== null
        ? national?.clubRates?.(fixture.homeTeamId, fixture.awayTeamId)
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
      : calculateExpectedGoals(
          strengths?.league ?? null,
          home ?? null,
          away ?? null,
        );
    const leagueClubRates =
      stage === 'REGULAR_SEASON' &&
      baseRates?.lowData === false &&
      fixture.homeTeamId !== null &&
      fixture.awayTeamId !== null
        ? strengths?.domesticClubRates?.(fixture.homeTeamId, fixture.awayTeamId)
        : null;
    const expectedGoals = clubRates
      ? { ...clubRates, lowData: cl?.adjusted?.lowData ?? true }
      : leagueClubRates
        ? { ...leagueClubRates, lowData: false }
        : baseRates;
    if (expectedGoals === null) continue;

    const id = await publishPrediction({
      fixture,
      modelVersion: clubRates
        ? championsLeagueClubModelVersion
        : cl?.adjusted
          ? championsLeagueDomesticModelVersion
          : leagueClubRates
            ? domesticLeagueClubModelVersion
            : predictionModelConfig.version,
      dataCutoff,
      expectedGoals,
      modelOptions: clubRates
        ? { ...modelOptions, clubStrengths: championsLeagueClubStrengthSettings }
        : leagueClubRates
          ? {
              ...modelOptions,
              domesticClubStrengths: domesticLeagueClubStrengthSettings,
            }
          : modelOptions,
    });
    if (id !== null) publishedCount += 1;
  }

  return {
    fixtureCount: fixtures.length,
    publishedCount,
    skippedCount: fixtures.length - publishedCount,
  };
}

/** Publish the next seven days after all selected datasets have been saved. */
export async function publishSyncedPredictions(
  syncedCompetitions: readonly { competitionCode: string; season: number }[],
  { signal }: { signal?: AbortSignal } = {},
): Promise<void> {
  signal?.throwIfAborted();
  const dataCutoff = new Date();
  const until = new Date(dataCutoff.getTime() + 7 * 86_400_000);
  for (const competition of syncedCompetitions) {
    signal?.throwIfAborted();
    const code = siteCompetitionCodes.find(
      (candidate) => candidate === competition.competitionCode,
    );
    if (code === undefined) continue;

    await publishUpcomingPredictions(code, competition.season, {
      dataCutoff,
      until,
      signal,
    });
  }
  signal?.throwIfAborted();
}
