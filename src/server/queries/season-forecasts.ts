import 'server-only';

import { and, desc, eq } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';

import type { SiteCompetitionCode } from '@/lib/config/competitions';

import { footballCacheTags } from '../cache-tags';
import { db } from '../db/client';
import { competitions, seasonForecastFailures, seasonForecasts } from '../db/schema';
import { getCompetitionSeasons } from './competitions';
import { getCompetitionTeams } from './teams';

async function getLatestSeasonForecast(code: SiteCompetitionCode, season: number) {
  'use cache';

  cacheLife('minutes');
  cacheTag(
    footballCacheTags.competition(code),
    footballCacheTags.season(code, season),
  );

  try {
    const [row] = await db
      .select({ id: seasonForecasts.id, forecast: seasonForecasts.forecast })
      .from(seasonForecasts)
      .innerJoin(competitions, eq(seasonForecasts.competitionId, competitions.id))
      .where(
        and(
          eq(competitions.code, code),
          eq(seasonForecasts.season, season),
          eq(
            seasonForecasts.kind,
            code === 'CL' ? 'champions-league-stages' : 'league-table',
          ),
        ),
      )
      .orderBy(
        desc(seasonForecasts.dataCutoff),
        desc(seasonForecasts.calculatedAt),
        desc(seasonForecasts.id),
      )
      .limit(1);

    return row ?? null;
  } catch {
    throw new Error('season forecast could not be loaded');
  }
}

async function getSeasonForecastFailure(code: SiteCompetitionCode, season: number) {
  'use cache';

  cacheLife('minutes');
  cacheTag(
    footballCacheTags.competition(code),
    footballCacheTags.season(code, season),
  );
  try {
    const [failure] = await db
      .select({
        reason: seasonForecastFailures.reason,
        stage: seasonForecastFailures.stage,
        dataCutoff: seasonForecastFailures.dataCutoff,
      })
      .from(seasonForecastFailures)
      .innerJoin(
        competitions,
        eq(seasonForecastFailures.competitionId, competitions.id),
      )
      .where(
        and(eq(competitions.code, code), eq(seasonForecastFailures.season, season)),
      );
    return failure ?? null;
  } catch {
    // A diagnostic read should not prevent the normal unpublished state from rendering.
    return null;
  }
}

export async function getCurrentSeasonForecast(code: SiteCompetitionCode) {
  const [season] = await getCompetitionSeasons(code);
  if (season === undefined) return { status: 'unpublished', failure: null } as const;

  const archived = await getLatestSeasonForecast(code, season);
  if (archived === null) {
    return {
      status: 'unpublished',
      failure: await getSeasonForecastFailure(code, season),
    } as const;
  }

  const teams = await getCompetitionTeams(code, season);
  return {
    status: 'published' as const,
    ...archived,
    teamNames: Object.fromEntries(teams.map(({ id, shortName }) => [id, shortName])),
  };
}
