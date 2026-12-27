import 'server-only';

import { unstable_rethrow } from 'next/navigation';

import { getTeam } from '@/server/queries/teams';

import { compareHref, parseCompareTeamId } from './compare-selection';

export async function getCompareShareData(query: {
  a?: string | string[];
  b?: string | string[];
}) {
  const a = parseCompareTeamId(query.a);
  const b = parseCompareTeamId(query.b);
  if (a === null || b === null || a === b) return { status: 'invalid' } as const;

  if (!process.env.DATABASE_URL) return { status: 'unavailable' } as const;

  try {
    const [first, second] = await Promise.all([getTeam(a), getTeam(b)]);
    if (!first || !second) return { status: 'invalid' } as const;

    return {
      status: 'ready',
      canonical: compareHref({ a, b }),
      teams: [first.name, second.name],
    } as const;
  } catch (error) {
    unstable_rethrow(error);
    console.error('compare share data could not be loaded');
    return { status: 'unavailable' } as const;
  }
}
