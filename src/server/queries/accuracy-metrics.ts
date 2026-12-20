import 'server-only';

import { and, asc, desc, eq, gte, inArray, lt, lte, or, sql } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';
import { z } from 'zod';

import {
  competitionConfig,
  siteCompetitionCodes,
  type CompetitionCode,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import {
  summarizeMatchAccuracy,
  type MatchAccuracyMetrics,
  type MatchAccuracyRow,
} from '@/lib/model/accuracy-metrics';
import { assessPredictionResult } from '@/lib/model/prediction-result';

import { footballCacheTags } from '../cache-tags';
import { db } from '../db/client';
import { competitions, matchObservations, predictions, teams } from '../db/schema';
import { getCompetitionSeasons } from './competitions';
import { publishedPredictionOrder, publicPredictionVersions } from './predictions';

const competitionCodes = Object.keys(competitionConfig) as CompetitionCode[];
const accuracyScopeSchema = z.object({
  competitionCode: z.enum(competitionCodes),
  modelVersion: z.string().refine((version) => version.trim().length > 0),
  source: z.enum(['published', 'backtest']),
  from: z.date(),
  until: z.date(),
  resultsBefore: z.date(),
  teamId: z.int32().optional(),
});

export type MatchAccuracyScope = z.infer<typeof accuracyScopeSchema>;
export type StoredMatchAccuracyRow = MatchAccuracyRow & {
  readonly predictionId: number;
  readonly kickoffAt: Date;
  readonly competitionCode: CompetitionCode;
  readonly matchday: number | null;
  readonly stage: string;
};

export async function loadMatchAccuracyRows(
  scope: Readonly<MatchAccuracyScope>,
): Promise<StoredMatchAccuracyRow[]> {
  const sample = await loadMatchAccuracySample(scope);
  return sample.rows;
}

/** Report metrics for the selected version, source, period and optional team. */
export async function loadMatchAccuracyReport(scope: Readonly<MatchAccuracyScope>) {
  const sample = await loadMatchAccuracySample(scope);
  return { scope: sample.scope, summary: summarizeMatchAccuracy(sample.rows) };
}

export type SiteAccuracyPeriod = 'd7' | 'd30' | 'season';

/** Keep the comparison across all site competitions when filtering the detailed report. */
export async function getSiteAccuracyReport(
  period: SiteAccuracyPeriod,
  competition: SiteCompetitionCode | null,
) {
  const {
    asOf,
    summary,
    competitionSummaries,
    roundAccuracy,
    unexpectedMatches,
    tournamentAccuracy,
  } = await getSiteAccuracyReports(period);
  const selected =
    competition === null
      ? null
      : competitionSummaries.find(({ code }) => code === competition)!;
  return {
    asOf,
    summary: selected?.summary ?? summary,
    roundAccuracy: selected?.roundAccuracy ?? roundAccuracy,
    unexpectedMatches:
      competition === null
        ? unexpectedMatches
        : unexpectedMatches.filter(
            ({ competitionCode }) => competitionCode === competition,
          ),
    tournamentAccuracy,
  };
}

async function getSiteAccuracyReports(period: SiteAccuracyPeriod) {
  'use cache';

  const codes = siteCompetitionCodes;
  cacheLife('minutes');
  cacheTag(
    footballCacheTags.matches,
    footballCacheTags.teams,
    ...codes.map(footballCacheTags.competition),
  );

  const asOf = new Date();
  const common = { source: 'published' as const, until: asOf, resultsBefore: asOf };
  const rows =
    period === 'season'
      ? (
          await Promise.all(
            codes.map(async (code) => {
              const [season] = await getCompetitionSeasons(code);
              if (season === undefined) return [];
              return selectMatchAccuracyRows({
                ...common,
                competitionCodes: [code],
                season,
              });
            }),
          )
        ).flat()
      : await selectMatchAccuracyRows({
          ...common,
          competitionCodes: codes,
          from: new Date(asOf.getTime() - (period === 'd7' ? 7 : 30) * 86_400_000),
        });

  const summary = summarizeMatchAccuracy(rows);
  const roundAccuracy = summarizeAccuracyRounds(rows);
  const competitionSummaries = codes.map((code) => {
    const competitionRows = rows.filter((row) => row.competitionCode === code);
    return {
      code,
      summary: summarizeMatchAccuracy(competitionRows),
      roundAccuracy: summarizeAccuracyRounds(competitionRows),
    };
  });
  const [unexpectedMatches, emblems] = await Promise.all([
    loadUnexpectedMatches(rows, summary.metrics?.unexpectedResults.matches ?? []),
    getAccuracyCompetitionEmblems(),
  ]);
  const tournamentAccuracy = {
    competitions: competitionSummaries.map(({ code, summary }) => ({
      code,
      emblem: emblems[code] ?? null,
      ...accuracyTableValues(summary),
    })),
    total: accuracyTableValues(summary),
  };
  return {
    asOf,
    summary,
    competitionSummaries,
    roundAccuracy,
    unexpectedMatches,
    tournamentAccuracy,
  };
}

/** Group only numbered rounds of the regular leagues and Champions League league phase. */
function summarizeAccuracyRounds(rows: readonly StoredMatchAccuracyRow[]) {
  const groups = new Map<number, StoredMatchAccuracyRow[]>();
  for (const row of rows) {
    const { competitionCode, stage, matchday } = row;
    const roundStage = competitionCode === 'CL' ? 'LEAGUE_STAGE' : 'REGULAR_SEASON';
    if (
      stage !== roundStage ||
      matchday === null ||
      !Number.isSafeInteger(matchday) ||
      matchday <= 0
    )
      continue;
    const group = groups.get(matchday);
    if (group) group.push(row);
    else groups.set(matchday, [row]);
  }
  return [...groups]
    .sort(([left], [right]) => left - right)
    .flatMap(([matchday, roundRows]) => {
      const { sampleSize, correctCount, metrics } =
        summarizeMatchAccuracy(roundRows);
      return metrics
        ? [
            {
              matchday,
              sampleSize,
              correctCount,
              accuracy: metrics.accuracy,
              alwaysHomeAccuracy: metrics.baselines.alwaysHome.accuracy,
            },
          ]
        : [];
    });
}

export type AccuracyRound = ReturnType<typeof summarizeAccuracyRounds>[number];

function accuracyTableValues({
  sampleSize,
  correctCount,
  metrics,
}: ReturnType<typeof summarizeMatchAccuracy>) {
  return {
    sampleSize,
    correctCount,
    accuracy: metrics?.accuracy ?? null,
    brierScore: metrics?.brierScore ?? null,
  };
}

async function getAccuracyCompetitionEmblems() {
  'use cache';
  cacheLife('hours');
  cacheTag(...siteCompetitionCodes.map(footballCacheTags.competition));

  try {
    const rows = await db
      .select({ code: competitions.code, emblem: competitions.emblem })
      .from(competitions)
      .where(inArray(competitions.code, siteCompetitionCodes));
    return Object.fromEntries(rows.map(({ code, emblem }) => [code, emblem]));
  } catch {
    throw new Error('competition emblems could not be loaded');
  }
}

export type TournamentAccuracy = Awaited<
  ReturnType<typeof getSiteAccuracyReports>
>['tournamentAccuracy'];

/** Join club metadata only for the matches selected by the accuracy calculation. */
async function loadUnexpectedMatches(
  rows: readonly StoredMatchAccuracyRow[],
  unexpected: MatchAccuracyMetrics['unexpectedResults']['matches'],
) {
  if (unexpected.length === 0) return [];
  const rowsById = new Map(rows.map((row) => [row.matchId, row]));
  const selected = unexpected.map((result) => ({
    result,
    row: rowsById.get(result.matchId)!,
  }));
  // The accuracy calculation includes only observations with two teams and a valid score.
  const teamIds = [
    ...new Set(
      selected.flatMap(({ row: { match } }) => [
        match.homeTeamId!,
        match.awayTeamId!,
      ]),
    ),
  ];
  try {
    const clubs = await db
      .select({
        id: teams.id,
        name: teams.name,
        shortName: teams.shortName,
        crest: teams.crest,
      })
      .from(teams)
      .where(inArray(teams.id, teamIds));
    const clubsById = new Map(clubs.map((club) => [club.id, club]));
    return selected.map(
      ({ result, row: { competitionCode, kickoffAt, match } }) => ({
        ...result,
        competitionCode,
        kickoffAt,
        homeTeam: clubsById.get(match.homeTeamId!) ?? null,
        awayTeam: clubsById.get(match.awayTeamId!) ?? null,
        homeGoals: match.homeGoals90!,
        awayGoals: match.awayGoals90!,
      }),
    );
  } catch {
    throw new Error('unexpected match details could not be loaded');
  }
}

export type UnexpectedMatch = Awaited<
  ReturnType<typeof loadUnexpectedMatches>
>[number];

/** A rolling seven-day report for the forecasts shown across site competitions. */
export async function getSiteWeeklyAccuracy() {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.matches);

  const until = new Date();
  const from = new Date(until.getTime() - 7 * 86_400_000);
  const rows = await selectMatchAccuracyRows({
    competitionCodes: siteCompetitionCodes,
    source: 'published',
    from,
    until,
    resultsBefore: until,
  });
  const { sampleSize, correctCount, metrics } = summarizeMatchAccuracy(rows);
  return {
    sampleSize,
    correctCount,
    metrics: metrics && {
      accuracy: metrics.accuracy,
      brierScore: metrics.brierScore,
      uniformBrierScore: metrics.baselines.uniformBrierScore,
    },
  };
}

async function getCompetitionSeasonAccuracy(
  code: SiteCompetitionCode,
  season: number,
) {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.matches, footballCacheTags.season(code, season));

  const until = new Date();
  const rows = await selectMatchAccuracyRows({
    competitionCodes: [code],
    season,
    source: 'published',
    until,
    resultsBefore: until,
  });
  const { metrics } = summarizeMatchAccuracy(rows);
  return { rows, brierScore: metrics?.brierScore ?? null };
}

export async function getTeamSeasonAccuracy(
  teamId: number,
  code: SiteCompetitionCode,
  season: number,
) {
  const { rows, brierScore: tournamentBrierScore } =
    await getCompetitionSeasonAccuracy(code, season);
  const teamRows = rows.filter(
    ({ match }) => match.homeTeamId === teamId || match.awayTeamId === teamId,
  );
  const { sampleSize, correctCount, metrics } = summarizeMatchAccuracy(teamRows);
  const outcomes = teamRows
    .flatMap(({ matchId, kickoffAt, match, prediction }) => {
      const assessment =
        prediction && assessPredictionResult(match, prediction.favorite);
      return assessment ? [{ matchId, kickoffAt, correct: assessment.correct }] : [];
    })
    .sort((a, b) => a.kickoffAt.getTime() - b.kickoffAt.getTime());

  return {
    sampleSize,
    correctCount,
    accuracy: metrics?.accuracy ?? null,
    brierScore: metrics?.brierScore ?? null,
    tournamentBrierScore,
    outcomes,
  };
}

async function loadMatchAccuracySample(
  scope: Readonly<MatchAccuracyScope>,
): Promise<{ scope: MatchAccuracyScope; rows: StoredMatchAccuracyRow[] }> {
  const input = accuracyScopeSchema.safeParse(scope);
  if (!input.success || input.data.from >= input.data.until) {
    throw new RangeError('invalid match accuracy scope');
  }
  const selectedScope = {
    ...input.data,
    from: new Date(input.data.from.getTime()),
    until: new Date(input.data.until.getTime()),
    resultsBefore: new Date(input.data.resultsBefore.getTime()),
  };
  const rows = await selectMatchAccuracyRows({
    ...selectedScope,
    competitionCodes: [selectedScope.competitionCode],
  });
  return { scope: selectedScope, rows };
}

/**
 * Select one saved forecast per fixture before until, within the supplied scope.
 * Score against the latest observation strictly before resultsBefore. Select that
 * observation before checking its status and fixture identity so that a new state
 * can invalidate an older result. Retrospective forecasts may be recorded after
 * the result cutoff because their recorded time is separate from their data cutoff.
 */
async function selectMatchAccuracyRows({
  competitionCodes,
  source,
  modelVersion,
  teamId,
  season,
  from,
  until,
  resultsBefore,
}: Pick<MatchAccuracyScope, 'source' | 'until' | 'resultsBefore'> &
  Partial<Pick<MatchAccuracyScope, 'modelVersion' | 'teamId' | 'from'>> & {
    competitionCodes: readonly CompetitionCode[];
    season?: number;
  }): Promise<StoredMatchAccuracyRow[]> {
  try {
    const result = db
      .select({
        competitionId: matchObservations.competitionId,
        season: matchObservations.season,
        matchday: matchObservations.matchday,
        stage: matchObservations.stage,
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

    const rows = await db
      .selectDistinctOn([predictions.matchId], {
        matchId: predictions.matchId,
        predictionId: predictions.id,
        kickoffAt: predictions.kickoffAt,
        competitionCode: sql<CompetitionCode>`${competitions.code}`,
        matchday: result.matchday,
        stage: result.stage,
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
          inArray(competitions.code, competitionCodes),
          eq(predictions.source, source),
          modelVersion === undefined
            ? publicPredictionVersions()
            : eq(predictions.modelVersion, modelVersion),
          teamId === undefined
            ? undefined
            : or(
                eq(predictions.homeTeamId, teamId),
                eq(predictions.awayTeamId, teamId),
              ),
          season === undefined ? undefined : eq(result.season, season),
          from === undefined ? undefined : gte(predictions.kickoffAt, from),
          lt(predictions.kickoffAt, until),
          lt(predictions.kickoffAt, resultsBefore),
          lte(predictions.recordedAt, sql`now()`),
          eq(result.status, 'FINISHED'),
          gte(result.homeGoals90, 0),
          gte(result.awayGoals90, 0),
        ),
      )
      .orderBy(asc(predictions.matchId), ...publishedPredictionOrder);
    return rows;
  } catch {
    // Driver errors may contain connection details or query parameters.
    throw new Error('match accuracy rows could not be loaded');
  }
}
