import 'server-only';

import { and, asc, eq, inArray, max } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';

import {
  siteCompetitionCodes,
  type CompetitionCode,
} from '@/lib/config/competitions';

import { footballCacheTags } from '../cache-tags';
import { db } from '../db/client';
import { competitions, standings, teamCompetitions, teams } from '../db/schema';

const teamFields = {
  id: teams.id,
  name: teams.name,
  shortName: teams.shortName,
  tla: teams.tla,
  crest: teams.crest,
  clubColors: teams.clubColors,
};

export async function getTeam(teamId: number) {
  'use cache';

  cacheLife('hours');
  cacheTag(footballCacheTags.teams);

  try {
    const [team] = await db
      .select(teamFields)
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);

    return team ?? null;
  } catch {
    // Driver errors may contain connection details or query parameters.
    throw new Error('team could not be loaded');
  }
}

export async function getCompetitionTeams(
  competitionCode: CompetitionCode,
  season: number,
) {
  'use cache';

  cacheLife('hours');
  cacheTag(
    footballCacheTags.teams,
    footballCacheTags.competition(competitionCode),
    footballCacheTags.season(competitionCode, season),
  );

  try {
    const rows = await db
      .select(teamFields)
      .from(teamCompetitions)
      .innerJoin(teams, eq(teamCompetitions.teamId, teams.id))
      .innerJoin(competitions, eq(teamCompetitions.competitionId, competitions.id))
      .where(
        and(
          eq(competitions.code, competitionCode),
          eq(teamCompetitions.season, season),
        ),
      )
      .orderBy(asc(teams.shortName), asc(teams.id));

    return rows;
  } catch {
    throw new Error('competition teams could not be loaded');
  }
}

/** Team participation in the latest stored season of each site competition. */
export async function getTeamCurrentCompetitions(teamId: number) {
  'use cache';

  cacheLife('minutes');
  cacheTag(footballCacheTags.teams);

  try {
    const latestSeasons = db
      .select({
        competitionId: teamCompetitions.competitionId,
        season: max(teamCompetitions.season).as('latest_season'),
      })
      .from(teamCompetitions)
      .groupBy(teamCompetitions.competitionId)
      .as('latest_seasons');

    return await db
      .select({
        code: competitions.code,
        season: teamCompetitions.season,
        position: standings.position,
        points: standings.points,
        stage: standings.stage,
      })
      .from(teamCompetitions)
      .innerJoin(
        latestSeasons,
        and(
          eq(latestSeasons.competitionId, teamCompetitions.competitionId),
          eq(latestSeasons.season, teamCompetitions.season),
        ),
      )
      .innerJoin(competitions, eq(competitions.id, teamCompetitions.competitionId))
      .leftJoin(
        standings,
        and(
          eq(standings.competitionId, teamCompetitions.competitionId),
          eq(standings.teamId, teamCompetitions.teamId),
          eq(standings.season, teamCompetitions.season),
        ),
      )
      .where(
        and(
          eq(teamCompetitions.teamId, teamId),
          inArray(competitions.code, siteCompetitionCodes),
        ),
      );
  } catch {
    throw new Error('team competitions could not be loaded');
  }
}
