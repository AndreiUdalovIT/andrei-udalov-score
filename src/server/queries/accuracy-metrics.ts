import 'server-only';

import { and, asc, desc, eq, gte, lt, lte, sql } from 'drizzle-orm';
import { z } from 'zod';

import { competitionConfig, type CompetitionCode } from '@/lib/config/competitions';
import type { MatchAccuracyRow } from '@/lib/model/accuracy-metrics';

import { db } from '../db/client';
import { competitions, matchObservations, predictions } from '../db/schema';

const competitionCodes = Object.keys(competitionConfig) as CompetitionCode[];
const accuracyScopeSchema = z.object({
  competitionCode: z.enum(competitionCodes),
  modelVersion: z.string().refine((version) => version.trim().length > 0),
  source: z.enum(['published', 'backtest']),
  from: z.date(),
  until: z.date(),
  resultsBefore: z.date(),
});

export type MatchAccuracyScope = z.infer<typeof accuracyScopeSchema>;
export type StoredMatchAccuracyRow = MatchAccuracyRow & {
  readonly predictionId: number;
  readonly kickoffAt: Date;
};

/**
 * Select one saved forecast per fixture in [from, until) for one source and version.
 * Score against the latest observation strictly before resultsBefore. Select that
 * observation before checking its status and fixture identity so that a new state
 * can invalidate an older result. Retrospective forecasts may be recorded after
 * the result cutoff because their recorded time is separate from their data cutoff.
 */
export async function loadMatchAccuracyRows(
  scope: Readonly<MatchAccuracyScope>,
): Promise<StoredMatchAccuracyRow[]> {
  const input = accuracyScopeSchema.safeParse(scope);
  if (!input.success || input.data.from >= input.data.until) {
    throw new RangeError('invalid match accuracy scope');
  }
  const { competitionCode, source, modelVersion } = input.data;
  const from = new Date(input.data.from.getTime());
  const until = new Date(input.data.until.getTime());
  const resultsBefore = new Date(input.data.resultsBefore.getTime());

  try {
    const result = db
      .select({
        competitionId: matchObservations.competitionId,
        kickoffAt: matchObservations.utcDate,
        status: matchObservations.status,
        homeTeamId: matchObservations.homeTeamId,
        awayTeamId: matchObservations.awayTeamId,
        homeGoals90: matchObservations.homeGoals90,
        awayGoals90: matchObservations.awayGoals90,
      })
      .from(matchObservations)
      .where(
        and(
          eq(matchObservations.matchId, predictions.matchId),
          lt(matchObservations.observedAt, resultsBefore),
        ),
      )
      .orderBy(desc(matchObservations.observedAt), desc(matchObservations.id))
      .limit(1)
      .as('match_result');

    return await db
      .selectDistinctOn([predictions.matchId], {
        matchId: predictions.matchId,
        predictionId: predictions.id,
        kickoffAt: predictions.kickoffAt,
        match: {
          status: result.status,
          homeTeamId: result.homeTeamId,
          awayTeamId: result.awayTeamId,
          homeGoals90: result.homeGoals90,
          awayGoals90: result.awayGoals90,
        },
        prediction: sql<
          NonNullable<MatchAccuracyRow['prediction']>
        >`jsonb_build_object(
          'outcomes', ${predictions.probabilities}->'outcomes',
          'favorite', ${predictions.probabilities}->'favorite',
          'tailUpperBound', ${predictions.probabilities}->'tailUpperBound',
          'topScores', ${predictions.probabilities}->'topScores'
        )`,
      })
      .from(predictions)
      .innerJoinLateral(
        result,
        and(
          eq(result.kickoffAt, predictions.kickoffAt),
          eq(result.homeTeamId, predictions.homeTeamId),
          eq(result.awayTeamId, predictions.awayTeamId),
        ),
      )
      .innerJoin(competitions, eq(competitions.id, result.competitionId))
      .where(
        and(
          eq(competitions.code, competitionCode),
          eq(predictions.source, source),
          eq(predictions.modelVersion, modelVersion),
          gte(predictions.kickoffAt, from),
          lt(predictions.kickoffAt, until),
          lt(predictions.kickoffAt, resultsBefore),
          lte(predictions.recordedAt, sql`now()`),
          eq(result.status, 'FINISHED'),
          gte(result.homeGoals90, 0),
          gte(result.awayGoals90, 0),
        ),
      )
      .orderBy(
        asc(predictions.matchId),
        desc(predictions.dataCutoff),
        desc(predictions.recordedAt),
        desc(predictions.id),
      );
  } catch {
    // Driver errors may contain connection details or query parameters.
    throw new Error('match accuracy rows could not be loaded');
  }
}
