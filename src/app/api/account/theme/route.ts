import { connection } from 'next/server';

import { withAuth } from '@/server/auth/server';
import { handleAccountThemeRequest } from '@/server/preferences/theme';

async function handle(request: Request) {
  await connection();
  try {
    return await withAuth((auth, database) =>
      handleAccountThemeRequest(request, auth, database),
    );
  } catch {
    return Response.json(
      { code: 'THEME_UNAVAILABLE' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export { handle as GET, handle as POST };
