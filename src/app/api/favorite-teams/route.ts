import { connection } from 'next/server';

import {
  favoriteCardBatchSize,
  type FavoriteTeamCardsResponse,
} from '@/lib/football/favorite-team-card';

const headers = { 'Cache-Control': 'no-store' };

export async function GET(request: Request) {
  await connection();
  const values = new URL(request.url).searchParams.getAll('ids');
  const tokens = values.length === 1 ? (values[0]?.split(',') ?? []) : [];
  if (
    tokens.length === 0 ||
    tokens.length > favoriteCardBatchSize ||
    tokens.some((id) => !/^[1-9]\d*$/.test(id) || Number(id) > 2_147_483_647)
  ) {
    return Response.json(
      { error: 'invalid favorite team IDs' },
      { status: 400, headers },
    );
  }
  const teamIds = [...new Set(tokens.map(Number))];

  if (!process.env.DATABASE_URL) {
    return Response.json(
      { error: 'favorite team data unavailable' },
      { status: 503, headers },
    );
  }

  try {
    const { getFavoriteTeamCard } = await import('@/server/queries/favorite-teams');
    const cards = await Promise.all(
      teamIds.map(async (teamId) => {
        try {
          return { teamId, card: await getFavoriteTeamCard(teamId) };
        } catch {
          return { teamId, card: null, error: 'unavailable' as const };
        }
      }),
    );
    if (cards.every((entry) => entry.error))
      throw new Error('favorite cards unavailable');
    return Response.json({ cards } satisfies FavoriteTeamCardsResponse, { headers });
  } catch {
    return Response.json(
      { error: 'favorite team data unavailable' },
      { status: 503, headers },
    );
  }
}
