import { unstable_rethrow } from 'next/navigation';

import { ErrorState } from '@/components/common/error-state';
import type { matches, teams } from '@/server/db/schema';
import { getMatchForm } from '@/server/queries/matches';

import { MatchFormPanel } from './match-form-panel';

type FormFixture = Pick<
  typeof matches.$inferSelect,
  'competitionId' | 'season' | 'utcDate' | 'homeTeamId' | 'awayTeamId'
> & {
  competition: { name: string };
  homeTeam: Pick<typeof teams.$inferSelect, 'crest'> | null;
  awayTeam: Pick<typeof teams.$inferSelect, 'crest'> | null;
};

export async function MatchForm({
  match,
  homeName,
  awayName,
}: {
  match: FormFixture;
  homeName: string;
  awayName: string;
}) {
  const { competitionId, season, utcDate, homeTeamId, awayTeamId } = match;
  if (homeTeamId === null || awayTeamId === null || homeTeamId === awayTeamId)
    return null;

  let form;
  try {
    form = await getMatchForm(
      competitionId,
      season,
      utcDate,
      homeTeamId,
      awayTeamId,
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error('match form could not be loaded');
    return (
      <ErrorState
        title="Не удалось загрузить форму команд"
        text="Попробуйте обновить страницу позже."
      />
    );
  }

  return (
    <MatchFormPanel
      competition={match.competition.name}
      home={{
        id: homeTeamId,
        name: homeName,
        crest: match.homeTeam?.crest ?? null,
        history: form.home,
      }}
      away={{
        id: awayTeamId,
        name: awayName,
        crest: match.awayTeam?.crest ?? null,
        history: form.away,
      }}
    />
  );
}
