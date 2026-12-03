import 'server-only';

import {
  and,
  asc,
  between,
  count,
  desc,
  eq,
  getTableColumns,
  sql,
} from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';

import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import type { CompetitionCode } from '@/lib/config/competitions';

import { footballCacheTags } from '../cache-tags';
import { db } from '../db/client';
import { competitions, matches, standingsSnapshots } from '../db/schema';

/** One complete table per round, preferring a timely official snapshot. */
export async function getCompetitionStandingsHistory(
  competitionCode: CompetitionCode,
  season: number,
) {
  'use cache';

  cacheLife('minutes');
  cacheTag(
    footballCacheTags.competition(competitionCode),
    footballCacheTags.season(competitionCode, season),
  );

  const config = getCompetitionSeasonConfig(competitionCode, season);
  if (!config) return { snapshots: [], coverage: null };

  try {
    const matchesPerRound = config.teamCount / 2;
    const roundWindows = db.$with('round_windows').as(
      db
        .select({
          matchday: matches.matchday,
          fixtures: count().as('fixtures'),
          finished: sql<number>`
            sum(count(*) filter (where ${matches.status} = 'FINISHED'))
            over (order by ${matches.matchday})
          `.as('finished'),
          lastKickoff: sql<Date>`
            max(max(${matches.utcDate})) over (order by ${matches.matchday})
          `.as('last_kickoff'),
          nextKickoff: sql<Date | null>`
            min(min(${matches.utcDate})) over (
              order by ${matches.matchday}
              rows between 1 following and unbounded following
            )
          `.as('next_kickoff'),
        })
        .from(matches)
        .innerJoin(competitions, eq(matches.competitionId, competitions.id))
        .where(
          and(
            eq(competitions.code, competitionCode),
            eq(matches.season, season),
            eq(matches.stage, config.mainStage),
            between(matches.matchday, 1, config.matchdays),
          ),
        )
        .groupBy(matches.matchday),
    );
    const rounds = standingsSnapshots.matchday;
    const snapshotRows = standingsSnapshots.rows;
    const capturedAt = standingsSnapshots.capturedAt;
    const snapshots = await db
      .with(roundWindows)
      .selectDistinctOn([rounds], getTableColumns(standingsSnapshots))
      .from(standingsSnapshots)
      .innerJoin(competitions, eq(standingsSnapshots.competitionId, competitions.id))
      .leftJoin(roundWindows, eq(roundWindows.matchday, rounds))
      .where(
        and(
          eq(competitions.code, competitionCode),
          eq(standingsSnapshots.season, season),
          between(rounds, 1, config.matchdays),
          sql`jsonb_array_length(${snapshotRows}) = ${config.teamCount}`,
          sql`(
            select count(distinct entry->>'teamId')
            from jsonb_array_elements(${snapshotRows}) as entry
          ) = ${config.teamCount}`,
          sql`not exists (
            select 1 from jsonb_array_elements(${snapshotRows}) as entry
            where entry->>'stage' is distinct from ${config.mainStage}
          )`,
          // A current table can already include another round or be mid-round.
          sql`(
            ${standingsSnapshots.source} = 'reconstructed' or (
              ${standingsSnapshots.source} = 'official'
              and ${roundWindows.fixtures} = ${matchesPerRound}
              and ${roundWindows.finished} = ${rounds} * ${matchesPerRound}
              and ${capturedAt} >= ${roundWindows.lastKickoff}
              and (
                ${roundWindows.nextKickoff} > ${capturedAt}
                or ${rounds} = ${config.matchdays}
              )
              and not exists (
                select 1 from jsonb_array_elements(${snapshotRows}) as entry
                where entry->>'playedGames' is distinct from ${rounds}::text
              )
            )
          )`,
        ),
      )
      .orderBy(
        asc(rounds),
        sql`case when ${standingsSnapshots.source} = 'official' then 0 else 1 end`,
        desc(capturedAt),
        desc(standingsSnapshots.id),
      );

    const availableMatchdays = snapshots.flatMap(({ matchday }) =>
      matchday === null ? [] : [matchday],
    );
    const available = new Set(availableMatchdays);
    const throughMatchday = availableMatchdays.at(-1) ?? 0;

    return {
      snapshots,
      coverage: {
        seasonMatchdays: config.matchdays,
        throughMatchday,
        availableMatchdays,
        missingMatchdays: Array.from(
          { length: throughMatchday },
          (_, index) => index + 1,
        ).filter((matchday) => !available.has(matchday)),
      },
    };
  } catch {
    // Driver errors may contain connection details or query parameters.
    throw new Error('competition standings history could not be loaded');
  }
}
