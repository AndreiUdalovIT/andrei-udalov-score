import 'server-only';

import { and, asc, desc, eq, getTableColumns, lt, sql } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';

import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import type { CompetitionCode } from '@/lib/config/competitions';

import { footballCacheTags } from '../cache-tags';
import { db } from '../db/client';
import { competitions, standings, standingsSnapshots, teams } from '../db/schema';
import { completeStandingsSnapshot } from '../db/standings-snapshot-condition';

export async function getCompetitionStandings(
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
    const rows = await db
      .select({
        ...getTableColumns(standings),
        goalDifference: sql<number>`${standings.goalsFor} - ${standings.goalsAgainst}`,
        team: getTableColumns(teams),
      })
      .from(standings)
      .innerJoin(competitions, eq(standings.competitionId, competitions.id))
      .innerJoin(teams, eq(standings.teamId, teams.id))
      .where(
        and(eq(competitions.code, competitionCode), eq(standings.season, season)),
      )
      .orderBy(
        asc(standings.stage),
        asc(standings.group),
        asc(standings.position),
        asc(standings.teamId),
      );

    return rows;
  } catch {
    // Driver errors may contain connection details or query parameters.
    throw new Error('competition standings could not be loaded');
  }
}

export async function getOfficialStandingsCapturedAt(
  competitionCode: CompetitionCode,
  season: number,
) {
  'use cache';

  cacheLife('minutes');
  cacheTag(
    footballCacheTags.competition(competitionCode),
    footballCacheTags.season(competitionCode, season),
  );

  try {
    const [snapshot] = await db
      .select({ capturedAt: standingsSnapshots.capturedAt })
      .from(standingsSnapshots)
      .innerJoin(competitions, eq(standingsSnapshots.competitionId, competitions.id))
      .where(
        and(
          eq(competitions.code, competitionCode),
          eq(standingsSnapshots.season, season),
          eq(standingsSnapshots.source, 'official'),
        ),
      )
      .orderBy(desc(standingsSnapshots.capturedAt))
      .limit(1);
    return snapshot?.capturedAt ?? null;
  } catch {
    throw new Error('official standings capture time could not be loaded');
  }
}

/** Latest complete official table captured before this fixture, for its two teams. */
export async function getPrematchStandingsSnapshot(
  competitionCode: CompetitionCode,
  season: number,
  teamIds: readonly [number, number],
  before: Date,
) {
  'use cache';

  cacheLife('minutes');
  cacheTag(
    footballCacheTags.competition(competitionCode),
    footballCacheTags.season(competitionCode, season),
  );

  const config = getCompetitionSeasonConfig(competitionCode, season);
  if (!config) return null;

  try {
    const [snapshot] = await db
      .select({
        capturedAt: standingsSnapshots.capturedAt,
        rows: standingsSnapshots.rows,
      })
      .from(standingsSnapshots)
      .innerJoin(competitions, eq(standingsSnapshots.competitionId, competitions.id))
      .where(
        and(
          eq(competitions.code, competitionCode),
          eq(standingsSnapshots.season, season),
          eq(standingsSnapshots.source, 'official'),
          lt(standingsSnapshots.capturedAt, before),
          completeStandingsSnapshot(config.teamCount, config.mainStage),
          sql`${standingsSnapshots.rows} @> ${JSON.stringify(teamIds.map((teamId) => ({ teamId })))}::jsonb`,
        ),
      )
      .orderBy(desc(standingsSnapshots.capturedAt), desc(standingsSnapshots.id))
      .limit(1);

    return snapshot
      ? {
          capturedAt: snapshot.capturedAt,
          rows: snapshot.rows.filter((row) => teamIds.includes(row.teamId)),
        }
      : null;
  } catch {
    // Driver errors may contain connection details or query parameters.
    throw new Error('prematch standings snapshot could not be loaded');
  }
}
