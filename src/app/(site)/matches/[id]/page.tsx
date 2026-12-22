import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, unstable_rethrow } from 'next/navigation';
import { cache, Suspense } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LocalTime } from '@/components/common/local-time';
import { FavoriteTeamMark } from '@/components/football/favorite-team-mark';
import { MatchStatus, statusKind } from '@/components/football/match-status';
import { TeamLogo } from '@/components/football/team-logo';
import { Skeleton } from '@/components/ui/skeleton';
import { readScoreWithoutShootout } from '@/lib/football/match-score';
import { isChampionsLeagueTwoLegStage } from '@/lib/model/champions-league/knockout-observation';
import { getMatch } from '@/server/queries/matches';

import { MatchChampionsLeagueTie } from './match-champions-league-tie';
import { MatchForecast } from './match-forecast';
import { MatchForm } from './match-form';
import { MatchHeadToHead } from './match-head-to-head';
import { MatchStandings } from './match-standings';

const kickoffFormat: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};

const loadMatchPage = cache(async (id: string) => {
  const matchId = Number(id);
  if (!/^[1-9]\d*$/.test(id) || matchId > 2_147_483_647) notFound();

  if (!process.env.DATABASE_URL) return { status: 'unconfigured' } as const;

  let match;
  try {
    match = await getMatch(matchId);
  } catch (error) {
    unstable_rethrow(error);
    console.error('match page could not be loaded');
    return { status: 'error' } as const;
  }
  if (!match) notFound();

  const homeName = match.homeTeam?.name ?? 'Хозяева пока неизвестны';
  const awayName = match.awayTeam?.name ?? 'Гости пока неизвестны';
  return { status: 'ready', match, homeName, awayName } as const;
});

export async function generateMetadata({
  params,
}: PageProps<'/matches/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const result = await loadMatchPage(id);
  if (
    result.status !== 'ready' ||
    (!result.match.homeTeam && !result.match.awayTeam)
  ) {
    return { title: 'Матч' };
  }

  return { title: `${result.homeName} — ${result.awayName}` };
}

function MatchHeaderTeam({
  team,
  name,
}: {
  team: { id: number; crest: string | null; tla: string | null } | null;
  name: string;
}) {
  const layout = 'flex min-w-0 flex-col items-center gap-2';
  const content = (
    <>
      <TeamLogo src={team?.crest} name={name} tla={team?.tla} size={40} />
      <span className="flex min-w-0 items-center justify-center gap-1.5">
        <span className="min-w-0 text-body font-semibold wrap-anywhere">{name}</span>
        <FavoriteTeamMark teamId={team?.id} />
      </span>
    </>
  );

  return team ? (
    <Link
      href={`/teams/${team.id}`}
      prefetch={false}
      aria-label={name}
      className={`${layout} rounded-md hover:underline focus-visible:outline-2
        focus-visible:outline-ring has-[[data-favorite-team]]:bg-primary-soft`}
    >
      {content}
    </Link>
  ) : (
    <div className={layout}>{content}</div>
  );
}

async function MatchContent({ params }: PageProps<'/matches/[id]'>) {
  const { id } = await params;
  const result = await loadMatchPage(id);
  if (result.status === 'unconfigured') {
    return <EmptyState title="Данные матча недоступны" />;
  }
  if (result.status === 'error') {
    return (
      <ErrorState
        title="Не удалось загрузить матч"
        text="Попробуйте обновить страницу позже."
      />
    );
  }
  const { match, homeName, awayName } = result;

  const kickoff = match.utcDate.toISOString();
  const kind = statusKind(match.status);
  const canShowScore =
    kind === 'live' || kind === 'suspended' || kind === 'finished';
  const score = canShowScore ? readScoreWithoutShootout(match) : null;
  const hasAdditionalPeriods =
    match.duration !== 'REGULAR' ||
    match.status === 'EXTRA_TIME' ||
    match.status === 'PENALTY_SHOOTOUT';
  const regularScore =
    canShowScore &&
    hasAdditionalPeriods &&
    match.homeGoals90 !== null &&
    match.awayGoals90 !== null
      ? `${match.homeGoals90} : ${match.awayGoals90}`
      : null;
  const finishedInExtraTime =
    match.status === 'FINISHED' && match.duration === 'EXTRA_TIME' && score !== null;

  return (
    <div className="space-y-4">
      <header
        className="space-y-4 rounded-lg border border-border bg-card p-4 text-center
          sm:p-6"
      >
        <h1 className="sr-only">
          {homeName} — {awayName}
        </h1>
        <div className="flex flex-col items-center gap-1">
          <p className="text-body font-semibold">{match.competition.name}</p>
          <LocalTime
            value={kickoff}
            options={kickoffFormat}
            className="text-caption text-muted-foreground"
          />
          {kind === 'upcoming' ? (
            <span className="text-caption text-muted-foreground">Запланирован</span>
          ) : (
            <MatchStatus status={match.status} kickoff={kickoff} showPhase />
          )}
        </div>
        <div
          className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start
            gap-2 sm:gap-6"
        >
          <MatchHeaderTeam team={match.homeTeam} name={homeName} />
          <p
            className="flex h-10 items-center justify-center gap-1 text-score
              whitespace-nowrap tabular-nums sm:text-2xl"
          >
            <span className="sr-only">
              {score ? 'Счёт ' : 'Счёт пока недоступен'}
            </span>
            {score ? (
              `${score.home} : ${score.away}`
            ) : (
              <span aria-hidden="true">—</span>
            )}
          </p>
          <MatchHeaderTeam team={match.awayTeam} name={awayName} />
        </div>
        {(regularScore || score?.penalties || finishedInExtraTime) && (
          <div
            className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-caption
              text-muted-foreground tabular-nums"
          >
            {finishedInExtraTime && <p>После дополнительного времени</p>}
            {regularScore && <p>За 90 минут {regularScore}</p>}
            {score?.penalties && (
              <p>
                По пенальти {score.penalties.home} : {score.penalties.away}
              </p>
            )}
          </div>
        )}
      </header>
      <Suspense
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка прогноза"
            className="h-40 rounded-lg"
          />
        }
      >
        <MatchForecast match={match} />
      </Suspense>
      {match.competition.code === 'CL' &&
        isChampionsLeagueTwoLegStage(match.stage) && (
          <Suspense
            fallback={
              <Skeleton
                role="status"
                aria-label="Загрузка матчей пары"
                className="h-40 rounded-lg"
              />
            }
          >
            <MatchChampionsLeagueTie match={match} />
          </Suspense>
        )}
      <Suspense
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка формы команд"
            className="h-52 rounded-lg"
          />
        }
      >
        <MatchForm match={match} homeName={homeName} awayName={awayName} />
      </Suspense>
      <Suspense
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка личных встреч"
            className="h-40 rounded-lg"
          />
        }
      >
        <MatchHeadToHead match={match} homeName={homeName} awayName={awayName} />
      </Suspense>
      <Suspense
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка таблицы команд"
            className="h-40 rounded-lg"
          />
        }
      >
        <MatchStandings match={match} homeName={homeName} awayName={awayName} />
      </Suspense>
    </div>
  );
}

export default function MatchPage(props: PageProps<'/matches/[id]'>) {
  return (
    <div className="py-6">
      <Suspense
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка матча"
            className="h-52 rounded-lg"
          />
        }
      >
        <MatchContent {...props} />
      </Suspense>
    </div>
  );
}
