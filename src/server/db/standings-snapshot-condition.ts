import { sql } from 'drizzle-orm';

import { standingsSnapshots } from './schema';

export function completeStandingsSnapshot(teamCount: number, stage: string) {
  const rows = standingsSnapshots.rows;
  return sql`
    jsonb_array_length(${rows}) = ${teamCount}
    and (
      select count(distinct entry->>'teamId')
      from jsonb_array_elements(${rows}) as entry
    ) = ${teamCount}
    and not exists (
      select 1 from jsonb_array_elements(${rows}) as entry
      where entry->>'stage' is distinct from ${stage}
    )
  `;
}
