import type { NextRequest } from 'next/server';

import {
  competitionConfig,
  findSiteCompetitionBySlug,
  lastLeagueCookie,
} from '@/lib/config/competitions';

export function GET(request: NextRequest) {
  const stored = request.cookies.get(lastLeagueCookie)?.value;
  const code = findSiteCompetitionBySlug(stored) ?? 'PL';

  return new Response(null, {
    status: 307,
    headers: {
      'Cache-Control': 'private, no-store',
      Location: `/leagues/${competitionConfig[code].slug}`,
    },
  });
}
