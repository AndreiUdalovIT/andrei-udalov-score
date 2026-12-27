import 'server-only';

import { notFound, unstable_rethrow } from 'next/navigation';
import { cache } from 'react';

import { getMatch } from '@/server/queries/matches';

export const loadMatchPage = cache(async (id: string) => {
  const matchId = Number(id);
  if (!/^[1-9]\d*$/.test(id) || matchId > 2_147_483_647) notFound();

  if (!process.env.DATABASE_URL) return { status: 'unconfigured' } as const;

  let match;
  try {
    match = await getMatch(matchId);
  } catch (error) {
    unstable_rethrow(error);
    console.error('match page could not be loaded');
    return { status: 'error' } as const;
  }
  if (!match) notFound();

  const homeName = match.homeTeam?.name ?? 'Хозяева пока неизвестны';
  const awayName = match.awayTeam?.name ?? 'Гости пока неизвестны';
  return { status: 'ready', match, homeName, awayName } as const;
});
