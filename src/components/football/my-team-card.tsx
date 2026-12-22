import { ChevronRight, Star } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { LocalTime } from '@/components/common/local-time';
import { Button } from '@/components/ui/button';
import { competitionConfig } from '@/lib/config/competitions';
import type {
  FavoriteTeamCardData,
  FavoriteTeamFixture,
} from '@/lib/football/favorite-team-card';

import { FavoriteTeamButton } from './favorite-team-button';
import { PredictionBar } from './prediction-bar';
import { ResultBadge } from './result-badge';
import { TeamLogo } from './team-logo';

export type MyTeamCardProps = FavoriteTeamCardData & { showFavorite?: boolean };

const kickoffFormat: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
};

const unknownTeam = 'Команда не определена';

function fixtureName({ homeTeam, awayTeam }: FavoriteTeamFixture) {
  return `${homeTeam ?? unknownTeam} — ${awayTeam ?? unknownTeam}`;
}

export function MyTeamCard({
  team,
  league,
  form,
  lastMatch,
  nextMatch,
  showFavorite = false,
}: MyTeamCardProps) {
  const recentForm = form.slice(-5);

  return (
    <article
      className="flex h-full min-w-0 flex-col gap-3 rounded-lg border border-border
        bg-card p-3 sm:p-4"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Link
          href={`/teams/${team.id}`}
          prefetch={false}
          aria-label={team.name}
          className="group/team-profile flex min-w-0 flex-1 items-center gap-2.5
            rounded-md focus-visible:outline-2 focus-visible:outline-ring"
        >
          <TeamLogo
            src={team.crest}
            name={team.fullName ?? team.name}
            tla={team.tla}
            size={40}
          />
          <div className="min-w-0 flex-1">
            <h3
              className="truncate font-semibold group-hover/team-profile:underline"
              title={team.fullName ?? team.name}
            >
              {team.name}
            </h3>
            {league && (
              <p className="text-caption text-muted-foreground">
                {competitionConfig[league.code].label}
                {league.standing && (
                  <>
                    {' '}
                    · {league.standing.position}-е место · {league.standing.points}{' '}
                    очк.
                  </>
                )}
              </p>
            )}
          </div>
        </Link>
        {showFavorite && (
          <FavoriteTeamButton teamId={team.id} teamName={team.name} />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-caption text-muted-foreground">Форма · 90 мин.</span>
        {recentForm.length > 0 ? (
          <ul
            className="flex gap-1"
            aria-label="Форма от раннего матча к последнему"
          >
            {recentForm.map((result, index) => (
              <li key={index} className="flex">
                <ResultBadge result={result} />
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-caption text-muted-foreground">Нет данных</span>
        )}
      </div>

      <div className="space-y-1 border-t border-border pt-3">
        <p className="text-caption text-muted-foreground">
          Последний матч · 90 мин.
        </p>
        {lastMatch ? (
          <Link
            href={`/matches/${lastMatch.id}`}
            prefetch={false}
            className="flex min-h-8 min-w-0 items-center gap-2 rounded-md
              text-body-sm hover:bg-muted focus-visible:outline-2
              focus-visible:outline-ring"
          >
            <span className="min-w-0 flex-1 truncate" title={fixtureName(lastMatch)}>
              {fixtureName(lastMatch)}
            </span>
            {lastMatch.score ? (
              <span className="shrink-0 font-semibold tabular-nums">
                {lastMatch.score.home} : {lastMatch.score.away}
              </span>
            ) : (
              <span className="shrink-0 text-muted-foreground">
                <span aria-hidden="true">—</span>
                <span className="sr-only">Счёт недоступен</span>
              </span>
            )}
            {lastMatch.result && <ResultBadge result={lastMatch.result} />}
          </Link>
        ) : (
          <p className="text-body-sm text-muted-foreground">Нет сыгранных матчей</p>
        )}
      </div>

      {nextMatch ? (
        <Link
          href={`/matches/${nextMatch.id}`}
          prefetch={false}
          className="-mx-2 mt-auto flex min-w-0 flex-col gap-1.5 rounded-md px-2
            py-1.5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <div
            className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5
              text-caption text-muted-foreground"
          >
            <span>Следующий матч</span>
            <span className="flex shrink-0 items-center gap-1">
              <LocalTime value={nextMatch.kickoff} options={kickoffFormat} />
              <ChevronRight aria-hidden="true" className="size-3" />
            </span>
          </div>
          <span
            className="truncate text-body-sm font-medium"
            title={fixtureName(nextMatch)}
          >
            {fixtureName(nextMatch)}
          </span>
          {nextMatch.prediction ? (
            <PredictionBar
              {...nextMatch.prediction.percentages}
              favorite={nextMatch.prediction.favorite}
              className="mt-1"
            />
          ) : (
            <span className="text-caption text-muted-foreground">Без прогноза</span>
          )}
        </Link>
      ) : (
        <div className="mt-auto space-y-1">
          <p className="text-caption text-muted-foreground">Следующий матч</p>
          <p className="text-body-sm text-muted-foreground">
            Расписание пока неизвестно
          </p>
        </div>
      )}
    </article>
  );
}

export function MyTeamCardList({
  label = 'Карточки команд',
  items,
}: {
  label?: string;
  items: readonly { id: number; content: ReactNode }[];
}) {
  return (
    <ul
      aria-label={label}
      tabIndex={0}
      className="relative flex min-w-0 snap-x snap-mandatory gap-3 overflow-x-auto
        overscroll-x-contain rounded-lg p-1 focus-visible:outline-2
        focus-visible:outline-ring @xl:grid
        @xl:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))] @xl:gap-4
        @xl:overflow-visible"
    >
      {items.map(({ id, content }) => (
        <li
          key={id}
          className="w-[min(18.5rem,calc(100%-1rem))] min-w-0 shrink-0 snap-start
            @xl:w-auto"
        >
          {content}
        </li>
      ))}
    </ul>
  );
}

export function MyTeams({ cards = [] }: { cards?: readonly MyTeamCardProps[] }) {
  return (
    <section aria-label="Мои команды" className="@container min-w-0 space-y-3">
      <h2 className="text-h2 font-semibold">Мои команды</h2>
      {cards.length > 0 ? (
        <MyTeamCardList
          items={cards.map((card) => ({
            id: card.team.id,
            content: <MyTeamCard {...card} />,
          }))}
        />
      ) : (
        <div
          className="flex flex-wrap items-center gap-3 rounded-lg border
            border-border bg-card p-4 sm:gap-4"
        >
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-md
              bg-primary-soft text-primary"
          >
            <Star className="size-4" />
          </span>
          <p className="min-w-40 flex-1 text-body-sm text-muted-foreground">
            Выбор избранных команд появится позже. Пока здесь можно следить за
            матчами и лигами.
          </p>
          <Button asChild variant="outline">
            <Link href="/leagues">Смотреть лиги</Link>
          </Button>
        </div>
      )}
    </section>
  );
}
