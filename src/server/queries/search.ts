import 'server-only';

import { asc, eq, inArray, max, sql } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';

import { competitionConfig, siteCompetitionCodes } from '@/lib/config/competitions';
import type { SearchIndex, SearchTeam } from '@/lib/football/search-index';

import { footballCacheTags } from '../cache-tags';
import { db } from '../db/client';
import { competitions, teamCompetitions, teams } from '../db/schema';

/** Searchable public clubs, including previous participants and their current tournaments. */
export async function getSearchIndex(): Promise<SearchIndex> {
  'use cache';

  cacheLife('hours');
  cacheTag(
    footballCacheTags.teams,
    ...siteCompetitionCodes.map(footballCacheTags.competition),
  );

  try {
    const latestSeasons = db
      .select({
        competitionId: teamCompetitions.competitionId,
        season: max(teamCompetitions.season).as('latest_season'),
      })
      .from(teamCompetitions)
      .groupBy(teamCompetitions.competitionId)
      .as('latest_search_seasons');

    const [competitionRows, rosterRows] = await Promise.all([
      db
        .select({
          code: competitions.code,
          name: competitions.name,
          emblem: competitions.emblem,
        })
        .from(competitions)
        .where(inArray(competitions.code, siteCompetitionCodes)),
      db
        .selectDistinct({
          id: teams.id,
          name: teams.name,
          shortName: teams.shortName,
          tla: teams.tla,
          crest: teams.crest,
          code: competitions.code,
          current: sql<boolean>`${teamCompetitions.season} = ${latestSeasons.season}`,
        })
        .from(teamCompetitions)
        .innerJoin(teams, eq(teamCompetitions.teamId, teams.id))
        .innerJoin(competitions, eq(teamCompetitions.competitionId, competitions.id))
        .innerJoin(
          latestSeasons,
          eq(latestSeasons.competitionId, teamCompetitions.competitionId),
        )
        .where(inArray(competitions.code, siteCompetitionCodes))
        .orderBy(asc(teams.shortName), asc(teams.id)),
    ]);

    const clubs = new Map<number, SearchTeam>();
    for (const { code, current, ...team } of rosterRows) {
      let club = clubs.get(team.id);
      if (!club) {
        club = { ...team, competitions: [] };
        clubs.set(team.id, club);
      }
      const siteCode = siteCompetitionCodes.find((candidate) => candidate === code);
      if (current && siteCode && !club.competitions.includes(siteCode)) {
        club.competitions.push(siteCode);
      }
    }

    return {
      teams: [...clubs.values()].map((club) => ({
        ...club,
        competitions: siteCompetitionCodes.filter((code) =>
          club.competitions.includes(code),
        ),
      })),
      competitions: siteCompetitionCodes.map((code) => {
        const competition = competitionRows.find((row) => row.code === code);
        return {
          code,
          name: competition?.name ?? competitionConfig[code].label,
          emblem: competition?.emblem ?? null,
        };
      }),
    };
  } catch {
    throw new Error('search index could not be loaded');
  }
}
