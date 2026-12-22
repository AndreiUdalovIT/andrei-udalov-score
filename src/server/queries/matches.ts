import 'server-only';

import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  gte,
  inArray,
  lt,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { cacheLife, cacheTag } from 'next/cache';

import {
  siteCompetitionCodes,
  type CompetitionCode,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import { predictionModelConfig } from '@/lib/config/model-predictions';
import { readScoreWithoutShootout } from '@/lib/football/match-score';
import type { StandingsVenue } from '@/lib/football/venue-stats';
import { orderTwoLegFixtures } from '@/lib/model/champions-league/knockout-fixtures';
import { isChampionsLeagueTwoLegStage } from '@/lib/model/champions-league/knockout-observation';
import { calculateTieAdvancement } from '@/lib/model/champions-league/tie-advancement';
import type { MatchProbabilities } from '@/lib/model/match-probabilities';
import { roundOutcomePercentages } from '@/lib/model/outcome-percentages';
import { assessPredictionResult } from '@/lib/model/prediction-result';
import type { Result } from '@/lib/types/football';

import { footballCacheTags } from '../cache-tags';
import { db } from '../db/client';
import { competitions, matches, predictions, teams } from '../db/schema';
import {
  publishedPredictionForFixture,
  publishedPredictionOrder,
} from './predictions';

const homeTeam = alias(teams, 'home_team');
const awayTeam = alias(teams, 'away_team');

const matchFields = {
  ...getTableColumns(matches),
  competition: {
    code: competitions.code,
    name: competitions.name,
    emblem: competitions.emblem,
  },
  homeTeam: getTableColumns(homeTeam),
  awayTeam: getTableColumns(awayTeam),
};

function selectMatches() {
  // Keep matches even when a knockout opponent is not known yet.
  return db
    .select(matchFields)
    .from(matches)
    .innerJoin(competitions, eq(matches.competitionId, competitions.id))
    .leftJoin(homeTeam, eq(matches.homeTeamId, homeTeam.id))
    .leftJoin(awayTeam, eq(matches.awayTeamId, awayTeam.id));
}

export async function getMatch(matchId: number) {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.matches, footballCacheTags.teams);

  try {
    const [match] = await selectMatches().where(eq(matches.id, matchId)).limit(1);

    return match ?? null;
  } catch {
    // Driver errors may contain connection details or query parameters.
    throw new Error('match could not be loaded');
  }
}

export async function getCompetitionMatches(
  competitionCode: CompetitionCode,
  season: number,
) {
  'use cache';

  cacheLife('minutes');
  cacheTag(
    footballCacheTags.teams,
    footballCacheTags.competition(competitionCode),
    footballCacheTags.season(competitionCode, season),
  );

  try {
    const rows = await selectMatches()
      .where(and(eq(competitions.code, competitionCode), eq(matches.season, season)))
      .orderBy(asc(matches.utcDate), asc(matches.id));

    return rows;
  } catch {
    throw new Error('competition matches could not be loaded');
  }
}

export type MatchFormGame = {
  id: number;
  kickoff: string;
  opponent: { id: number; name: string; crest: string | null };
  venue: Exclude<StandingsVenue, 'all'>;
  goalsFor: number;
  goalsAgainst: number;
  result: Result;
};

export type MatchFormHistory = Readonly<
  Record<StandingsVenue, readonly MatchFormGame[]>
>;

function formHistoryForTeam(
  rows: Awaited<ReturnType<typeof selectMatches>>,
  teamId: number,
  limit: number,
): MatchFormHistory {
  const games = rows.flatMap((row): MatchFormGame[] => {
    const atHome = row.homeTeamId === teamId;
    if (
      (!atHome && row.awayTeamId !== teamId) ||
      row.homeGoals90 === null ||
      row.awayGoals90 === null
    ) {
      return [];
    }

    const opponent = atHome ? row.awayTeam : row.homeTeam;
    if (!opponent || opponent.id === teamId) return [];
    const goalsFor = atHome ? row.homeGoals90 : row.awayGoals90;
    const goalsAgainst = atHome ? row.awayGoals90 : row.homeGoals90;

    return [
      {
        id: row.id,
        kickoff: row.utcDate.toISOString(),
        opponent: {
          id: opponent.id,
          name: opponent.shortName,
          crest: opponent.crest,
        },
        venue: atHome ? 'home' : 'away',
        goalsFor,
        goalsAgainst,
        result:
          goalsFor === goalsAgainst ? 'D' : goalsFor > goalsAgainst ? 'W' : 'L',
      },
    ];
  });

  return {
    all: games.slice(0, limit),
    home: games.filter(({ venue }) => venue === 'home').slice(0, limit),
    away: games.filter(({ venue }) => venue === 'away').slice(0, limit),
  };
}

/** Up to five regulation-time results per venue in this tournament before kickoff. */
export async function getMatchForm(
  competitionId: number,
  season: number,
  before: Date,
  homeTeamId: number,
  awayTeamId: number,
) {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.matches, footballCacheTags.teams);

  try {
    const teamIds = [homeTeamId, awayTeamId];
    const rows = await selectMatches()
      .where(
        and(
          eq(matches.competitionId, competitionId),
          inArray(matches.season, [season - 1, season]),
          eq(matches.status, 'FINISHED'),
          lt(matches.utcDate, before),
          or(
            inArray(matches.homeTeamId, teamIds),
            inArray(matches.awayTeamId, teamIds),
          ),
        ),
      )
      .orderBy(desc(matches.utcDate), desc(matches.id));

    return {
      home: formHistoryForTeam(rows, homeTeamId, 5),
      away: formHistoryForTeam(rows, awayTeamId, 5),
    };
  } catch {
    // Driver errors may contain connection details or query parameters.
    throw new Error('match form could not be loaded');
  }
}

/** Up to ten recent completed matches per venue across site competitions. */
export async function getTeamForm(teamId: number) {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.matches, footballCacheTags.teams);

  const limit = 10;
  try {
    const forVenue = (venue: 'home' | 'away') => {
      const [team, opponent] =
        venue === 'home'
          ? [matches.homeTeamId, matches.awayTeamId]
          : [matches.awayTeamId, matches.homeTeamId];

      return selectMatches()
        .where(
          and(
            eq(team, teamId),
            ne(opponent, teamId),
            inArray(competitions.code, siteCompetitionCodes),
            eq(matches.status, 'FINISHED'),
            gte(matches.homeGoals90, 0),
            gte(matches.awayGoals90, 0),
          ),
        )
        .orderBy(desc(matches.utcDate), desc(matches.id))
        .limit(limit);
    };

    const [home, away] = await Promise.all([forVenue('home'), forVenue('away')]);
    const rows = [...home, ...away].sort(
      (left, right) =>
        right.utcDate.getTime() - left.utcDate.getTime() || right.id - left.id,
    );
    return formHistoryForTeam(rows, teamId, limit);
  } catch {
    throw new Error('team form could not be loaded');
  }
}

/** Latest five regulation-time meetings before the supplied cutoff or now. */
export async function getHeadToHead(
  homeTeamId: number,
  awayTeamId: number,
  before?: Date,
) {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.matches, footballCacheTags.teams);

  try {
    const rows = await selectMatches()
      .where(
        and(
          eq(matches.status, 'FINISHED'),
          lt(matches.utcDate, before ?? new Date()),
          gte(matches.homeGoals90, 0),
          gte(matches.awayGoals90, 0),
          or(
            and(
              eq(matches.homeTeamId, homeTeamId),
              eq(matches.awayTeamId, awayTeamId),
            ),
            and(
              eq(matches.homeTeamId, awayTeamId),
              eq(matches.awayTeamId, homeTeamId),
            ),
          ),
        ),
      )
      .orderBy(desc(matches.utcDate), desc(matches.id))
      .limit(5);

    const summary = { home: 0, draw: 0, away: 0 };
    const goals = { home: 0, away: 0 };
    const games = rows.flatMap((row) => {
      const { homeTeam, awayTeam, homeGoals90, awayGoals90 } = row;
      if (!homeTeam || !awayTeam || homeGoals90 === null || awayGoals90 === null)
        return [];

      const firstAtHome = homeTeam.id === homeTeamId;
      goals.home += firstAtHome ? homeGoals90 : awayGoals90;
      goals.away += firstAtHome ? awayGoals90 : homeGoals90;

      if (homeGoals90 === awayGoals90) {
        summary.draw++;
      } else {
        const winnerId = homeGoals90 > awayGoals90 ? homeTeam.id : awayTeam.id;
        summary[winnerId === homeTeamId ? 'home' : 'away']++;
      }

      return [
        {
          id: row.id,
          kickoff: row.utcDate.toISOString(),
          competition: row.competition.name,
          homeTeamId: homeTeam.id,
          awayTeamId: awayTeam.id,
          home: homeTeam.shortName,
          away: awayTeam.shortName,
          homeCrest: homeTeam.crest,
          awayCrest: awayTeam.crest,
          homeGoals: homeGoals90,
          awayGoals: awayGoals90,
        },
      ];
    });
    return { games, summary, goals };
  } catch {
    // Driver errors may contain connection details or query parameters.
    throw new Error('head-to-head matches could not be loaded');
  }
}

type TieFixture = Pick<
  typeof matches.$inferSelect,
  | 'id'
  | 'season'
  | 'stage'
  | 'status'
  | 'utcDate'
  | 'homeTeamId'
  | 'awayTeamId'
  | 'duration'
  | 'homeGoals'
  | 'awayGoals'
  | 'homePenalties'
  | 'awayPenalties'
>;

function isFutureTieLeg(fixture: TieFixture, now: number) {
  return (
    (fixture.status === 'SCHEDULED' || fixture.status === 'TIMED') &&
    fixture.utcDate.getTime() > now
  );
}

function finishedTieLegScore(fixture: TieFixture) {
  return fixture.status === 'FINISHED' || fixture.status === 'AWARDED'
    ? readScoreWithoutShootout(fixture)
    : null;
}

async function loadTieLegRates(matchIds: readonly number[]) {
  return db
    .selectDistinctOn([matches.id], {
      id: matches.id,
      season: matches.season,
      stage: matches.stage,
      homeTeamId: predictions.homeTeamId,
      awayTeamId: predictions.awayTeamId,
      kickoffAt: predictions.kickoffAt,
      rates: predictions.expectedGoals,
    })
    .from(matches)
    .innerJoin(competitions, eq(competitions.id, matches.competitionId))
    .innerJoin(predictions, publishedPredictionForFixture())
    .where(
      and(
        eq(competitions.code, 'CL'),
        inArray(matches.id, matchIds),
        inArray(matches.status, ['SCHEDULED', 'TIMED']),
      ),
    )
    .orderBy(asc(matches.id), ...publishedPredictionOrder);
}

type TieAdvancement = {
  firstLegPlayed: boolean;
  probabilities: ReturnType<typeof calculateTieAdvancement>;
};

/** Read public goal rates for chronological two-leg pairs in a single query. */
export async function getChampionsLeagueTieAdvancements(
  pairs: readonly (readonly [TieFixture, TieFixture])[],
): Promise<Partial<Record<number, TieAdvancement>>> {
  const now = Date.now();
  const upcoming = pairs.flatMap(([first, second]) => {
    const score = finishedTieLegScore(first);
    return isFutureTieLeg(second, now) &&
      (score !== null || isFutureTieLeg(first, now))
      ? [{ first, second, score }]
      : [];
  });
  if (upcoming.length === 0) return {};

  const pendingIds = [
    ...new Set(
      upcoming.flatMap(({ first, second, score }) =>
        score ? [second.id] : [first.id, second.id],
      ),
    ),
  ];
  const byId = new Map<
    number,
    Awaited<ReturnType<typeof loadTieLegRates>>[number]
  >();
  try {
    for (const row of await loadTieLegRates(pendingIds)) byId.set(row.id, row);
  } catch {
    // Unavailable predictions must not hide the matches or their scores.
    console.error('Champions League advancement forecasts could not be loaded');
  }

  function ratesFor(fixture: TieFixture) {
    const row = byId.get(fixture.id);
    // The schedule may have changed since the fixture was loaded.
    return row &&
      row.season === fixture.season &&
      row.stage === fixture.stage &&
      row.homeTeamId === fixture.homeTeamId &&
      row.awayTeamId === fixture.awayTeamId &&
      row.kickoffAt.getTime() === fixture.utcDate.getTime()
      ? row.rates
      : null;
  }

  return Object.fromEntries(
    upcoming.map(({ first, second, score }) => {
      const firstRates = score ? null : ratesFor(first);
      const returnRates = ratesFor(second);
      const firstLeg = score
        ? { kind: 'result' as const, lead: score.home - score.away }
        : firstRates && { kind: 'forecast' as const, ...firstRates };
      let probabilities: TieAdvancement['probabilities'] = null;
      if (firstLeg && returnRates) {
        try {
          probabilities = calculateTieAdvancement(
            firstLeg,
            returnRates,
            predictionModelConfig.distribution,
          );
        } catch {
          console.error('Champions League advancement could not be calculated');
        }
      }
      return [first.id, { probabilities, firstLegPlayed: score !== null }];
    }),
  );
}

/** Read the two confirmed fixtures in the same knockout round. */
export async function getChampionsLeagueTie(
  season: number,
  stage: string,
  matchId: number,
  homeTeamId: number,
  awayTeamId: number,
) {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.matches, footballCacheTags.teams);

  if (!isChampionsLeagueTwoLegStage(stage) || homeTeamId === awayTeamId) return null;

  try {
    const rows = await selectMatches()
      .where(
        and(
          eq(competitions.code, 'CL'),
          eq(matches.season, season),
          eq(matches.stage, stage),
          or(
            and(
              eq(matches.homeTeamId, homeTeamId),
              eq(matches.awayTeamId, awayTeamId),
            ),
            and(
              eq(matches.homeTeamId, awayTeamId),
              eq(matches.awayTeamId, homeTeamId),
            ),
          ),
        ),
      )
      .limit(3);

    const fixtures = orderTwoLegFixtures(
      rows.map((row) => ({ ...row, matchId: row.id })),
    );
    if (!fixtures || !fixtures.some((fixture) => fixture.id === matchId))
      return null;

    const toLeg = (row: (typeof fixtures)[number]) => ({
      id: row.id,
      kickoff: row.utcDate.toISOString(),
      status: row.status,
      home: row.homeTeam?.shortName ?? '—',
      away: row.awayTeam?.shortName ?? '—',
      score: finishedTieLegScore(row),
    });
    const [firstFixture, secondFixture] = fixtures;
    const first = toLeg(firstFixture);
    const second = toLeg(secondFixture);
    const advancements = await getChampionsLeagueTieAdvancements([fixtures]);

    return {
      legs: [first, second] as const,
      advancement: advancements[firstFixture.id] ?? null,
      aggregate:
        first.score || second.score
          ? {
              firstTeam: (first.score?.home ?? 0) + (second.score?.away ?? 0),
              secondTeam: (first.score?.away ?? 0) + (second.score?.home ?? 0),
              complete: first.score !== null && second.score !== null,
            }
          : null,
    };
  } catch {
    // Driver errors may contain connection details or query parameters.
    throw new Error('Champions League tie could not be loaded');
  }
}

async function loadMatchFeed(filter: SQL | undefined, limit?: number) {
  const latest = db
    .select({
      outcomeProbabilities: sql<Pick<
        MatchProbabilities,
        'outcomes' | 'favorite'
      > | null>`jsonb_build_object(
          'outcomes', ${predictions.probabilities}->'outcomes',
          'favorite', ${predictions.probabilities}->'favorite'
        )`.as('outcome_probabilities'),
    })
    .from(predictions)
    .where(publishedPredictionForFixture())
    .orderBy(...publishedPredictionOrder)
    .limit(1)
    .as('latest_prediction');

  const feed = db
    .select({ ...matchFields, outcomeProbabilities: latest.outcomeProbabilities })
    .from(matches)
    .innerJoin(competitions, eq(matches.competitionId, competitions.id))
    .leftJoin(homeTeam, eq(matches.homeTeamId, homeTeam.id))
    .leftJoin(awayTeam, eq(matches.awayTeamId, awayTeam.id))
    .leftJoinLateral(latest, sql`true`)
    .where(filter)
    .orderBy(asc(matches.utcDate), asc(matches.id));

  const rows = await (limit === undefined ? feed : feed.limit(limit));
  return rows.map(({ outcomeProbabilities, ...match }) => {
    const prediction = outcomeProbabilities && {
      percentages: roundOutcomePercentages(outcomeProbabilities.outcomes),
      favorite: outcomeProbabilities.favorite,
      outcome: assessPredictionResult(match, outcomeProbabilities.favorite)?.outcome,
    };
    return { ...match, prediction };
  });
}

/** Match feed for a half-open UTC window, including the latest eligible publication. */
export async function getMatchFeed(from: Date, until: Date) {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.matches, footballCacheTags.teams);

  try {
    return await loadMatchFeed(
      and(
        inArray(competitions.code, siteCompetitionCodes),
        gte(matches.utcDate, from),
        lt(matches.utcDate, until),
      ),
    );
  } catch {
    throw new Error('match feed could not be loaded');
  }
}

/** Earliest saved match on or after the UTC boundary, excluding cancelled and postponed fixtures. */
export async function getNextCalendarMatch(
  from: Date,
  competition: SiteCompetitionCode | null,
) {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.matches, footballCacheTags.teams);

  try {
    const [match] = await loadMatchFeed(
      and(
        competition === null
          ? inArray(competitions.code, siteCompetitionCodes)
          : eq(competitions.code, competition),
        gte(matches.utcDate, from),
        ne(matches.status, 'CANCELLED'),
        ne(matches.status, 'POSTPONED'),
      ),
      1,
    );
    return match ?? null;
  } catch {
    throw new Error('next calendar match could not be loaded');
  }
}

/** Season fixtures with the same published predictions as the home feed. */
export async function getCompetitionMatchFeed(
  competitionCode: CompetitionCode,
  season: number,
) {
  'use cache';

  cacheLife('minutes');
  cacheTag(
    footballCacheTags.matches,
    footballCacheTags.teams,
    footballCacheTags.competition(competitionCode),
    footballCacheTags.season(competitionCode, season),
  );

  try {
    return await loadMatchFeed(
      and(eq(competitions.code, competitionCode), eq(matches.season, season)),
    );
  } catch {
    throw new Error('competition match feed could not be loaded');
  }
}

/** Team fixtures in the selected current seasons, with published predictions. */
export async function getTeamMatchFeed(
  teamId: number,
  seasons: readonly { code: SiteCompetitionCode; season: number }[],
  { upcomingLimit }: { upcomingLimit?: number } = {},
) {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.matches, footballCacheTags.teams);

  if (seasons.length === 0) return [];

  try {
    return await loadMatchFeed(
      and(
        or(eq(matches.homeTeamId, teamId), eq(matches.awayTeamId, teamId)),
        or(
          ...seasons.map(({ code, season }) =>
            and(eq(competitions.code, code), eq(matches.season, season)),
          ),
        ),
        upcomingLimit === undefined
          ? undefined
          : and(
              inArray(matches.status, ['SCHEDULED', 'TIMED']),
              gte(matches.utcDate, sql`now()`),
            ),
      ),
      upcomingLimit,
    );
  } catch {
    throw new Error('team match feed could not be loaded');
  }
}
