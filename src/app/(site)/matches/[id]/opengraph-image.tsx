import { renderSocialImage, socialImageSize } from '@/lib/social-image';

import { loadMatchPage } from './match-page-data';

export const alt = 'Матч · Udalov Score';
export const size = socialImageSize;
export const contentType = 'image/png';

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Europe/Moscow',
});

export default async function MatchImage({
  params,
}: Pick<PageProps<'/matches/[id]'>, 'params'>) {
  const { id } = await params;
  const result = await loadMatchPage(id);
  if (result.status !== 'ready') {
    return new Response(null, { status: 503 });
  }

  return renderSocialImage({
    label: result.match.competition.name,
    teams: [
      result.match.homeTeam ?? { name: result.homeName },
      result.match.awayTeam ?? { name: result.awayName },
    ],
    detail: `${dateFormat.format(result.match.utcDate)} МСК`,
  });
}
