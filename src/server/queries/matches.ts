import 'server-only';

import {
  and,
  asc,
  eq,
  getTableColumns,
  gte,
  inArray,
  lt,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { cacheLife, cacheTag } from 'next/cache';

import {
  siteCompetitionCodes,
  type CompetitionCode,
} from '@/lib/config/competitions';
import { predictionModelConfig } from '@/lib/config/model-predictions';
import type { MatchProbabilities } from '@/lib/model/match-probabilities';
import { roundOutcomePercentages } from '@/lib/model/outcome-percentages';
import { assessPredictionResult } from '@/lib/model/prediction-result';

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

async function loadMatchFeed(filter: SQL | undefined) {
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
    .where(publishedPredictionForFixture(predictionModelConfig.version))
    .orderBy(...publishedPredictionOrder)
    .limit(1)
    .as('latest_prediction');

  const rows = await db
    .select({ ...matchFields, outcomeProbabilities: latest.outcomeProbabilities })
    .from(matches)
    .innerJoin(competitions, eq(matches.competitionId, competitions.id))
    .leftJoin(homeTeam, eq(matches.homeTeamId, homeTeam.id))
    .leftJoin(awayTeam, eq(matches.awayTeamId, awayTeam.id))
    .leftJoinLateral(latest, sql`true`)
    .where(filter)
    .orderBy(asc(matches.utcDate), asc(matches.id));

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
