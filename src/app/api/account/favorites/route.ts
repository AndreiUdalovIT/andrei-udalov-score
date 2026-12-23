import { connection } from 'next/server';

import { withAuth } from '@/server/auth/server';
import { handleAccountFavoritesRequest } from '@/server/favorites/handler';

async function handle(request: Request) {
  await connection();
  try {
    return await withAuth((auth, database) =>
      handleAccountFavoritesRequest(request, auth, database),
    );
  } catch {
    return Response.json(
      { code: 'FAVORITES_UNAVAILABLE' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export { handle as GET, handle as POST };
