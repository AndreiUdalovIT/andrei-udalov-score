import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LocalTime } from '@/components/common/local-time';
import { MatchStatus, statusKind } from '@/components/football/match-status';
import { TeamLogo } from '@/components/football/team-logo';
import { Button } from '@/components/ui/button';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import { groupChampionsLeagueBracket } from '@/lib/football/champions-league-bracket';
import { readScoreWithoutShootout } from '@/lib/football/match-score';
import { cn } from '@/lib/utils';
import { getCompetitionSeasons } from '@/server/queries/competitions';
import { getCompetitionMatches } from '@/server/queries/matches';

const labels = {
  PLAYOFFS: { slug: 'play-offs', title: 'Стыки' },
  LAST_16: { slug: 'last-16', title: '1/8 финала' },
  QUARTER_FINALS: { slug: 'quarter-finals', title: '1/4 финала' },
  SEMI_FINALS: { slug: 'semi-finals', title: '1/2 финала' },
  FINAL: { slug: 'final', title: 'Финал' },
} as const;

const dateFormat = { day: 'numeric', month: 'short' } as const;

type Fixture = Awaited<ReturnType<typeof getCompetitionMatches>>[number];

function FixtureLink({ match, leg }: { match: Fixture; leg: string | undefined }) {
  const kickoff = match.utcDate.toISOString();
  const kind = statusKind(match.status);
  const score =
    kind === 'finished' || kind === 'live' || kind === 'suspended'
      ? readScoreWithoutShootout(match)
      : null;

  return (
    <Link
      href={`/matches/${match.id}`}
      prefetch={false}
      className="block space-y-2 px-3 py-2.5 hover:bg-muted/50 focus-visible:ring-2
        focus-visible:ring-ring focus-visible:ring-inset"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1
          text-caption text-muted-foreground"
      >
        {leg && <span>{leg}</span>}
        <LocalTime value={kickoff} options={dateFormat} />
        <MatchStatus status={match.status} kickoff={kickoff} compact />
      </div>
      {[
        { team: match.homeTeam, goals: score?.home },
        { team: match.awayTeam, goals: score?.away },
      ].map(({ team, goals }, side) => (
        <div key={side} className="flex min-w-0 items-center gap-2 text-body-sm">
          {team && <TeamLogo src={team.crest} name={team.name} size={20} />}
          <span className="min-w-0 flex-1 wrap-anywhere">
            {team?.shortName || team?.name || 'Команда не определена'}
          </span>
          <span className="font-semibold tabular-nums">{goals ?? '—'}</span>
        </div>
      ))}
      {score?.penalties && (
        <p className="text-caption text-muted-foreground tabular-nums">
          По пенальти {score.penalties.home} : {score.penalties.away}
        </p>
      )}
    </Link>
  );
}

async function loadBracket() {
  const [season] = await getCompetitionSeasons('CL');
  if (season === undefined) return null;

  const matches = await getCompetitionMatches('CL', season);
  const rounds = groupChampionsLeagueBracket(
    matches.map((match) => ({ ...match, matchId: match.id })),
    getCompetitionSeasonConfig('CL', season)?.format === 'league-phase',
  );
  return { rounds, season };
}

export async function ChampionsLeagueBracket({
  stage,
}: {
  stage: string | string[] | undefined;
}) {
  if (!process.env.DATABASE_URL) {
    return <EmptyState title="Данные сетки недоступны" />;
  }

  let data;
  try {
    data = await loadBracket();
  } catch (error) {
    unstable_rethrow(error);
    console.error('Champions League bracket fixtures could not be loaded');
    return <ErrorState title="Не удалось загрузить матчи плей-офф" />;
  }

  if (!data) return <EmptyState title="Данные сезона пока недоступны" />;
  const { rounds, season } = data;
  const firstPopulatedRound = rounds.find(({ ties }) => ties.length > 0);
  if (!firstPopulatedRound) {
    return <EmptyState title="Матчи плей-офф пока не опубликованы" />;
  }

  const activeStage =
    rounds.find((round) => labels[round.stage].slug === stage)?.stage ??
    firstPopulatedRound.stage;
  return (
    <div className="min-w-0 space-y-3">
      <p className="text-body-sm text-muted-foreground">
        Матчи по расписанию · Сезон {season}/{String(season + 1).slice(-2)}
      </p>
      <nav aria-label="Раунд плей-офф" className="flex flex-wrap gap-2 xl:hidden">
        {rounds.map((round) => {
          const label = labels[round.stage];
          const active = round.stage === activeStage;
          return (
            <Button
              asChild
              key={round.stage}
              size="lg"
              variant={active ? 'secondary' : 'outline'}
              className="px-3"
            >
              <Link
                href={`/leagues/cl?tab=bracket&stage=${label.slug}`}
                prefetch={false}
                scroll={false}
                aria-current={active ? 'page' : undefined}
              >
                {label.title}
              </Link>
            </Button>
          );
        })}
      </nav>
      <div
        className={cn(
          'grid gap-3',
          rounds.length === 5 ? 'xl:grid-cols-5' : 'xl:grid-cols-4',
        )}
      >
        {rounds.map((round) => {
          const label = labels[round.stage];
          return (
            <section
              key={round.stage}
              aria-labelledby={`bracket-${label.slug}`}
              className={cn(
                'min-w-0 space-y-2',
                round.stage !== activeStage && 'hidden xl:block',
              )}
            >
              <h3
                id={`bracket-${label.slug}`}
                className="text-body-sm font-semibold"
              >
                {label.title}
              </h3>
              {round.ties.length === 0 ? (
                <p className="text-caption text-muted-foreground">
                  Матчи пока не опубликованы
                </p>
              ) : (
                <ol className="space-y-2">
                  {round.ties.map(([first, second]) => (
                    <li
                      key={first.id}
                      className="divide-y divide-border overflow-hidden rounded-lg
                        border border-border bg-card"
                    >
                      <FixtureLink
                        match={first}
                        leg={second ? 'Первый матч' : undefined}
                      />
                      {second && <FixtureLink match={second} leg="Ответный матч" />}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
