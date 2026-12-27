import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import type { SiteCompetitionCode } from '@/lib/config/competitions';

import { ScorersTable } from './scorers-table';

export async function CurrentScorers({ code }: { code: SiteCompetitionCode }) {
  if (!process.env.DATABASE_URL) {
    return <ErrorState title="Данные бомбардиров недоступны" />;
  }

  let season;
  let scorers;
  let noGoals = false;
  try {
    const { getCompetitionSeasons } = await import('@/server/queries/competitions');
    [season] = await getCompetitionSeasons(code);
    if (season !== undefined) {
      const { getCompetitionScorers } = await import('@/server/queries/scorers');
      scorers = await getCompetitionScorers(code, season);
      if (scorers.length === 0) {
        const { getCompetitionMatches } = await import('@/server/queries/matches');
        const matches = await getCompetitionMatches(code, season);
        noGoals =
          matches.length > 0 &&
          matches.every(
            ({ status, homeGoals, awayGoals }) =>
              status === 'SCHEDULED' ||
              status === 'TIMED' ||
              (homeGoals === 0 && awayGoals === 0),
          );
      }
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error('competition scorers could not be loaded');
    return <ErrorState title="Не удалось загрузить список бомбардиров" />;
  }

  if (season === undefined || scorers === undefined) {
    return <EmptyState title="Данные текущего сезона пока недоступны" />;
  }
  if (scorers.length === 0) {
    return (
      <EmptyState
        title={
          noGoals ? 'В этом сезоне пока нет голов' : 'Список бомбардиров пока пуст'
        }
      />
    );
  }

  const rows = scorers.map(
    ({ playerId, playerName, playedMatches, goals, assists, penalties, team }) => ({
      playerId,
      playerName,
      playedMatches,
      goals,
      assists,
      penalties,
      team: {
        id: team.id,
        name: team.name,
        shortName: team.shortName,
        crest: team.crest,
      },
    }),
  );
  const seasonLabel = `${season}/${String(season + 1).slice(-2)}`;

  return (
    <div className="min-w-0 space-y-3">
      <p className="text-body-sm text-muted-foreground">Сезон {seasonLabel}</p>
      <ScorersTable rows={rows} seasonLabel={seasonLabel} />
    </div>
  );
}
