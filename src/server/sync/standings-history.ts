import 'server-only';

import { and, asc, between, eq, gte, notExists, sql } from 'drizzle-orm';

import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import type { ClientOptions } from '@/lib/football-data/client';

import { competitions, matches, standingsSnapshots } from '../db/schema';
import { completeStandingsSnapshot } from '../db/standings-snapshot-condition';

import { syncCompetitionStandings } from './standings';

type HistoryRequestOptions = {
  season: number;
  signal?: AbortSignal;
  requestCounter?: ClientOptions['requestCounter'];
};

type StandingsHistorySyncOptions = HistoryRequestOptions & {
  throughMatchday: number;
};

export const historyCompetitionCodes = ['PL', 'PD', 'BL1', 'SA', 'FL1'] as const;

export async function syncCompetitionStandingsHistory(
  competitionCode: string,
  { season, throughMatchday, signal, requestCounter }: StandingsHistorySyncOptions,
) {
  const code = historyCompetitionCodes.find(
    (code) => code === competitionCode.trim().toUpperCase(),
  );
  const config =
    code === undefined ? undefined : getCompetitionSeasonConfig(code, season);
  if (code === undefined || config === undefined) {
    throw new RangeError('round history requires a configured domestic season');
  }
  if (
    !Number.isSafeInteger(throughMatchday) ||
    throughMatchday < 1 ||
    throughMatchday > config.matchdays
  ) {
    throw new RangeError('throughMatchday is outside the configured season');
  }

  const options = {
    season,
    expectedTable: { teamCount: config.teamCount, stage: config.mainStage },
    signal,
    requestCounter,
  };
  const snapshots = [];
  for (let matchday = 1; matchday <= throughMatchday; matchday++) {
    const result = await syncCompetitionStandings(code, { ...options, matchday });
    snapshots.push({ matchday, rowCount: result.rowCount });
  }

  return { competitionCode: code, season, snapshots };
}

export async function syncMissingCompetitionStandingsHistory(
  competitionCode: string,
  { season, signal, requestCounter }: HistoryRequestOptions,
) {
  const code = historyCompetitionCodes.find(
    (candidate) => candidate === competitionCode,
  );
  if (!code || signal?.aborted) return null;
  const config = getCompetitionSeasonConfig(code, season);
  if (!config) return null;

  const { db } = await import('../db/client');
  const completedRounds = db.$with('completed_rounds').as(
    db
      .select({
        competitionId: matches.competitionId,
        matchday: matches.matchday,
        lastUpdated: sql<Date>`max(${matches.lastUpdated})`.as('last_updated'),
      })
      .from(matches)
      .innerJoin(competitions, eq(matches.competitionId, competitions.id))
      .where(
        and(
          eq(competitions.code, code),
          eq(matches.season, season),
          eq(matches.stage, config.mainStage),
          between(matches.matchday, 1, config.matchdays),
        ),
      )
      .groupBy(matches.competitionId, matches.matchday).having(sql`
        count(*) = ${config.teamCount / 2}
        and bool_and(${matches.status} in ('FINISHED', 'AWARDED'))
      `),
  );
  const pending = await db
    .with(completedRounds)
    .select({ matchday: completedRounds.matchday })
    .from(completedRounds)
    .where(
      notExists(
        db
          .select({ id: standingsSnapshots.id })
          .from(standingsSnapshots)
          .where(
            and(
              eq(standingsSnapshots.competitionId, completedRounds.competitionId),
              eq(standingsSnapshots.season, season),
              eq(standingsSnapshots.matchday, completedRounds.matchday),
              eq(standingsSnapshots.source, 'reconstructed'),
              gte(standingsSnapshots.capturedAt, completedRounds.lastUpdated),
              completeStandingsSnapshot(config.teamCount, config.mainStage),
            ),
          ),
      ),
    )
    .orderBy(asc(completedRounds.matchday));

  const options = {
    season,
    expectedTable: { teamCount: config.teamCount, stage: config.mainStage },
    signal,
    requestCounter,
  };
  const savedMatchdays: number[] = [];
  const failedMatchdays: number[] = [];
  for (const { matchday } of pending) {
    if (signal?.aborted) break;
    if (matchday === null) continue;
    try {
      await syncCompetitionStandings(code, { ...options, matchday });
      savedMatchdays.push(matchday);
    } catch {
      if (signal?.aborted) break;
      failedMatchdays.push(matchday);
    }
  }

  return { savedMatchdays, failedMatchdays };
}
