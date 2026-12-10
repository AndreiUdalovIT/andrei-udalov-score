import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { Suspense } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import { competitionConfig, siteCompetitionCodes } from '@/lib/config/competitions';
import { getTeamForm } from '@/server/queries/matches';
import { getTeamCurrentCompetitions } from '@/server/queries/teams';

import { TeamFormPanel } from './team-form-panel';
import { TeamUpcomingMatches } from './team-upcoming-matches';

export function TeamOverview({ teamId }: { teamId: number }) {
  return (
    <div className="space-y-4">
      <TeamCompetitions teamId={teamId} />
      <Suspense
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка ближайших матчей"
            className="h-28 rounded-lg"
          />
        }
      >
        <TeamUpcomingMatches teamId={teamId} />
      </Suspense>
      <Suspense
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка формы команды"
            className="h-28 rounded-lg"
          />
        }
      >
        <CurrentTeamForm teamId={teamId} />
      </Suspense>
    </div>
  );
}

async function CurrentTeamForm({ teamId }: { teamId: number }) {
  let history;
  try {
    history = await getTeamForm(teamId);
  } catch (error) {
    unstable_rethrow(error);
    console.error('team form could not be loaded');
    return <ErrorState title="Не удалось загрузить форму команды" />;
  }

  return <TeamFormPanel history={history} />;
}

async function TeamCompetitions({ teamId }: { teamId: number }) {
  let competitions;
  try {
    competitions = await getTeamCurrentCompetitions(teamId);
  } catch (error) {
    unstable_rethrow(error);
    console.error('team competitions could not be loaded');
    return <ErrorState title="Не удалось загрузить турниры команды" />;
  }

  return (
    <section aria-labelledby="team-competitions-heading" className="space-y-3">
      <h2 id="team-competitions-heading" className="text-h2 font-semibold">
        Турниры
      </h2>
      {competitions.length === 0 ? (
        <EmptyState title="Пока нет данных о турнирах команды" />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {siteCompetitionCodes.map((code) => {
            const row = competitions.find(
              (competition) => competition.code === code,
            );
            if (!row) return null;

            const { slug, label } = competitionConfig[code];
            const { season, stage, position, points } = row;
            const config = getCompetitionSeasonConfig(code, season);
            const hasStanding =
              position !== null &&
              points !== null &&
              (!config || stage === config.mainStage || stage === null);

            return (
              <li key={code}>
                <Link
                  href={`/leagues/${slug}`}
                  prefetch={false}
                  className="block h-full space-y-3 rounded-lg border border-border
                    bg-card p-4 transition-colors hover:border-primary/40
                    focus-visible:outline-2 focus-visible:outline-offset-2
                    focus-visible:outline-ring"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="text-body font-semibold">{label}</h3>
                      <p className="text-body-sm text-muted-foreground">
                        Сезон {season}/{String(season + 1).slice(-2)}
                      </p>
                    </div>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </div>
                  {hasStanding ? (
                    <dl className="flex gap-6 border-t border-border pt-3">
                      <div>
                        <dt className="text-body-sm text-muted-foreground">Место</dt>
                        <dd className="font-semibold tabular-nums">{position}</dd>
                      </div>
                      <div>
                        <dt className="text-body-sm text-muted-foreground">Очки</dt>
                        <dd className="font-semibold tabular-nums">{points}</dd>
                      </div>
                    </dl>
                  ) : (
                    <p
                      className="border-t border-border pt-3 text-body-sm
                        text-muted-foreground"
                    >
                      Таблица пока недоступна
                    </p>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
