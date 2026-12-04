import 'server-only';

import { sql } from 'drizzle-orm';

import type { SiteCompetitionCode } from '@/lib/config/competitions';

import { db } from '../db/client';
import { competitions, seasonForecastFailures } from '../db/schema';

export async function saveSeasonForecastFailure(
  competitionCode: SiteCompetitionCode,
  season: number,
  dataCutoff: Date,
  { reason, stage }: { reason: string; stage?: string },
) {
  await db.execute(sql`
    insert into ${seasonForecastFailures} (competition_id, season, data_cutoff, reason, stage)
    select ${competitions.id}, ${season}::integer, ${dataCutoff.toISOString()}::timestamptz,
      ${reason}::text, ${stage ?? null}::text
    from ${competitions}
    where ${competitions.code} = ${competitionCode}
    on conflict (competition_id, season) do update
    set data_cutoff = excluded.data_cutoff, reason = excluded.reason, stage = excluded.stage
    where ${seasonForecastFailures.dataCutoff} <= excluded.data_cutoff
  `);
}
