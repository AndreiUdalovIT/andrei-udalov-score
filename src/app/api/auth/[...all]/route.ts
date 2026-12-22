import { connection } from 'next/server';

import { handleAuthRequest } from '@/server/auth/handler';
import { withAuth } from '@/server/auth/server';

async function handle(request: Request) {
  await connection();
  try {
    return await withAuth((auth) => handleAuthRequest(request, auth));
  } catch {
    return Response.json(
      { code: 'AUTH_UNAVAILABLE' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export { handle as GET, handle as POST };
