import 'server-only';

import { and, desc, eq, getTableColumns, inArray, lte, or, sql } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';
import { z } from 'zod';

import {
  championsLeagueClubModelVersion,
  championsLeagueDomesticModelVersion,
  domesticLeagueClubCompetitionCodes,
  domesticLeagueClubModelVersion,
  predictionModelConfig,
} from '@/lib/config/model-predictions';
import { assessPredictionResult } from '@/lib/model/prediction-result';

import { footballCacheTags } from '../cache-tags';
import { db } from '../db/client';
import { competitions, matches, predictions } from '../db/schema';

const predictionLookupSchema = z.object({
  matchId: z.int32(),
  modelVersion: z
    .string()
    .refine((version) => version.trim().length > 0)
    .optional(),
});

export const publishedPredictionOrder = [
  desc(predictions.dataCutoff),
  desc(predictions.recordedAt),
  desc(predictions.id),
] as const;

export function publicPredictionVersions() {
  return or(
    eq(predictions.modelVersion, predictionModelConfig.version),
    and(
      inArray(competitions.code, domesticLeagueClubCompetitionCodes),
      eq(predictions.modelVersion, domesticLeagueClubModelVersion),
    ),
    and(
      eq(competitions.code, 'CL'),
      inArray(predictions.modelVersion, [
        championsLeagueDomesticModelVersion,
        championsLeagueClubModelVersion,
      ]),
    ),
  );
}

/** With no explicit version, use the public versions for the joined competition. */
export function publishedPredictionForFixture(modelVersion?: string) {
  return and(
    eq(predictions.matchId, matches.id),
    eq(predictions.source, 'published'),
    modelVersion === undefined
      ? publicPredictionVersions()
      : eq(predictions.modelVersion, modelVersion),
    eq(predictions.homeTeamId, matches.homeTeamId),
    eq(predictions.awayTeamId, matches.awayTeamId),
    eq(predictions.kickoffAt, matches.utcDate),
    inArray(matches.status, [
      'SCHEDULED',
      'TIMED',
      'IN_PLAY',
      'PAUSED',
      'EXTRA_TIME',
      'PENALTY_SHOOTOUT',
      'FINISHED',
      'SUSPENDED',
    ]),
    lte(predictions.publishedAt, sql`now()`),
  );
}

export async function getMatchPrediction(matchId: number, modelVersion: string) {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.matches);
  return loadMatchPrediction(matchId, modelVersion);
}

export async function getMatchPredictionAssessment(
  matchId: number,
  modelVersion?: string,
) {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.matches);
  return loadMatchPredictionAssessment(matchId, modelVersion);
}

export async function loadMatchPrediction(matchId: number, modelVersion: string) {
  const result = await loadMatchPredictionAssessment(matchId, modelVersion);
  return result?.prediction ?? null;
}

/**
 * Read published forecasts for the current participants and exact kickoff.
 * Omit the version to select the same public forecast as the match feed.
 * Prefer the newest input cutoff, then database receipt time and row ID.
 * The database clock limits visibility to publications already received.
 * The forecast and current 90-minute result share one SQL snapshot.
 */
export async function loadMatchPredictionAssessment(
  matchId: number,
  modelVersion?: string,
) {
  const input = predictionLookupSchema.safeParse({ matchId, modelVersion });
  if (!input.success) {
    throw new RangeError('invalid prediction lookup');
  }

  try {
    const [snapshot] = await db
      .select({
        prediction: getTableColumns(predictions),
        match: {
          status: matches.status,
          homeTeamId: matches.homeTeamId,
          awayTeamId: matches.awayTeamId,
          homeGoals90: matches.homeGoals90,
          awayGoals90: matches.awayGoals90,
        },
      })
      .from(matches)
      .innerJoin(competitions, eq(competitions.id, matches.competitionId))
      .innerJoin(predictions, publishedPredictionForFixture(input.data.modelVersion))
      .where(eq(matches.id, input.data.matchId))
      .orderBy(...publishedPredictionOrder)
      .limit(1);

    if (snapshot === undefined) return null;
    return {
      prediction: snapshot.prediction,
      assessment: assessPredictionResult(
        snapshot.match,
        snapshot.prediction.probabilities.favorite,
      ),
    };
  } catch {
    // Driver errors may contain connection details or query parameters.
    throw new Error('match prediction could not be loaded');
  }
}
