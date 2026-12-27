import { renderSocialImage } from '@/lib/social-image';

import { getCompareShareData } from '../compare-share-data';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const a = searchParams.getAll('a');
  const b = searchParams.getAll('b');
  if (a.length !== 1 || b.length !== 1) {
    return new Response(null, { status: 404 });
  }

  const result = await getCompareShareData({ a: a[0], b: b[0] });
  if (result.status !== 'ready') {
    return new Response(null, {
      status: result.status === 'invalid' ? 404 : 503,
    });
  }

  return renderSocialImage({
    label: 'Сравнение команд',
    teams: result.teams,
    detail: 'Статистика, форма и очные встречи',
  });
}
