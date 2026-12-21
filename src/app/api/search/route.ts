import { connection } from 'next/server';

const headers = { 'Cache-Control': 'no-store' };

export async function GET() {
  await connection();
  if (!process.env.DATABASE_URL) {
    return Response.json(
      { error: 'search data unavailable' },
      { status: 503, headers },
    );
  }

  try {
    const { getSearchIndex } = await import('@/server/queries/search');
    return Response.json(await getSearchIndex(), { headers });
  } catch {
    return Response.json(
      { error: 'search data unavailable' },
      { status: 503, headers },
    );
  }
}
