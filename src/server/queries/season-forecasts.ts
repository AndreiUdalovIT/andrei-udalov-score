import 'server-only';

import { and, desc, eq, inArray } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';

import type { SiteCompetitionCode } from '@/lib/config/competitions';

import { footballCacheTags } from '../cache-tags';
import { db } from '../db/client';
import {
  competitions,
  seasonForecastFailures,
  seasonForecasts,
  teams,
} from '../db/schema';
import { getCompetitionSeasons } from './competitions';

async function getLatestSeasonForecast(code: SiteCompetitionCode, season: number) {
  'use cache';

  cacheLife('minutes');
  cacheTag(
    footballCacheTags.teams,
    footballCacheTags.competition(code),
    footballCacheTags.season(code, season),
  );

  try {
    const [row] = await db
      .select({
        id: seasonForecasts.id,
        forecast: seasonForecasts.forecast,
        dataCutoff: seasonForecasts.dataCutoff,
      })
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

    if (!row) return null;

    const forecastTeams =
      'forecast' in row.forecast ? row.forecast.forecast?.teams : row.forecast.teams;
    const teamIds = Array.isArray(forecastTeams)
      ? forecastTeams.map(({ teamId }) => teamId)
      : [];
    const clubRows =
      teamIds.length === 0
        ? []
        : await db
            .select({ id: teams.id, shortName: teams.shortName, crest: teams.crest })
            .from(teams)
            .where(inArray(teams.id, teamIds));

    return {
      ...row,
      teamsById: Object.fromEntries(
        clubRows.map(({ id, shortName, crest }) => [id, { shortName, crest }]),
      ),
    };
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
    // A diagnostic read should not prevent the forecast page from rendering.
    return null;
  }
}

export async function getCurrentSeasonForecast(code: SiteCompetitionCode) {
  const [season] = await getCompetitionSeasons(code);
  if (season === undefined) return { status: 'unpublished', failure: null } as const;

  const [archived, failure] = await Promise.all([
    getLatestSeasonForecast(code, season),
    getSeasonForecastFailure(code, season),
  ]);
  if (archived === null) return { status: 'unpublished', failure } as const;

  const { id, forecast, dataCutoff, teamsById } = archived;
  return {
    status: 'published' as const,
    id,
    forecast,
    dataCutoff,
    failure: failure !== null && failure.dataCutoff > dataCutoff ? failure : null,
    teamsById,
  };
}
