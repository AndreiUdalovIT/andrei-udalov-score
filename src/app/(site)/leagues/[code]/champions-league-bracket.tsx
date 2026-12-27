import { Check } from 'lucide-react';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { connection } from 'next/server';
import type { ReactNode } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LocalTime } from '@/components/common/local-time';
import { FavoriteTeamMark } from '@/components/football/favorite-team-mark';
import { MatchStatus, statusKind } from '@/components/football/match-status';
import { SeasonForecastFreshness } from '@/components/football/season-forecast-unavailable';
import { TeamLogo } from '@/components/football/team-logo';
import { Button } from '@/components/ui/button';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import { groupChampionsLeagueBracket } from '@/lib/football/champions-league-bracket';
import { readScoreWithoutShootout } from '@/lib/football/match-score';
import { CHAMPIONS_LEAGUE_FORECAST_ALGORITHM } from '@/lib/model/champions-league/forecast';
import { replayPublishedChampionsLeagueScenario } from '@/lib/model/champions-league/knockout-snapshot';
import { cn } from '@/lib/utils';
import { getCompetitionSeasons } from '@/server/queries/competitions';
import {
  getChampionsLeagueTieAdvancements,
  getCompetitionMatches,
} from '@/server/queries/matches';
import { getCurrentSeasonForecast } from '@/server/queries/season-forecasts';

const labels = {
  PLAYOFFS: { slug: 'play-offs', title: 'Стыки' },
  LAST_16: { slug: 'last-16', title: '1/8 финала' },
  QUARTER_FINALS: { slug: 'quarter-finals', title: '1/4 финала' },
  SEMI_FINALS: { slug: 'semi-finals', title: '1/2 финала' },
  FINAL: { slug: 'final', title: 'Финал' },
} as const;

const dateFormat = { day: 'numeric', month: 'short' } as const;

type Fixture = Awaited<ReturnType<typeof getCompetitionMatches>>[number];

const clubLinkClass = `flex min-w-0 items-center gap-2 rounded-sm hover:underline
  focus-visible:outline-2 focus-visible:outline-ring`;

function FixtureCard({ match, leg }: { match: Fixture; leg: string | undefined }) {
  const kickoff = match.utcDate.toISOString();
  const kind = statusKind(match.status);
  const score =
    kind === 'finished' || kind === 'live' || kind === 'suspended'
      ? readScoreWithoutShootout(match)
      : null;
  const clubs = [
    { team: match.homeTeam, goals: score?.home },
    { team: match.awayTeam, goals: score?.away },
  ].map(({ team, goals }) => ({
    team,
    goals,
    name: team?.shortName || team?.name || 'Команда не определена',
  }));

  return (
    <div
      className="relative space-y-2 px-3 py-2.5 hover:bg-muted/50
        has-[[data-favorite-team]]:bg-primary-soft
        has-[[data-favorite-team]]:hover:bg-primary/20"
    >
      <Link
        href={`/matches/${match.id}`}
        prefetch={false}
        className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1
          text-caption text-muted-foreground after:absolute after:inset-0
          focus-visible:after:ring-2 focus-visible:after:ring-ring
          focus-visible:after:ring-inset"
      >
        <span className="sr-only">{clubs.map(({ name }) => name).join(' — ')}</span>
        {leg && <span>{leg}</span>}
        <LocalTime value={kickoff} options={dateFormat} />
        <MatchStatus status={match.status} kickoff={kickoff} compact />
      </Link>
      {clubs.map(({ team, goals, name }, side) => (
        <div key={side} className="flex min-w-0 items-center gap-2 text-body-sm">
          {team ? (
            <Link
              href={`/teams/${team.id}`}
              prefetch={false}
              className={cn(clubLinkClass, 'relative z-10 flex-1')}
            >
              <TeamLogo src={team.crest} name={name} size={20} />
              <span className="min-w-0 wrap-anywhere">{name}</span>
              <FavoriteTeamMark teamId={team.id} />
            </Link>
          ) : (
            <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
          )}
          <span className="font-semibold tabular-nums">{goals ?? '—'}</span>
        </div>
      ))}
      {score?.penalties && (
        <p className="text-caption text-muted-foreground tabular-nums">
          По пенальти {score.penalties.home} : {score.penalties.away}
        </p>
      )}
    </div>
  );
}

async function loadBracket() {
  const [season] = await getCompetitionSeasons('CL');
  if (season === undefined) return null;

  const matches = await getCompetitionMatches('CL', season);
  const canShowScenario =
    getCompetitionSeasonConfig('CL', season)?.format === 'league-phase';
  const rounds = groupChampionsLeagueBracket(
    matches.map((match) => ({ ...match, matchId: match.id })),
    canShowScenario,
  );
  return { rounds, season, canShowScenario };
}

type Stage = keyof typeof labels;
type BracketMode = 'schedule' | 'scenario';
type Round = { stage: Stage; content: ReactNode };
type TeamInfo = { shortName: string; crest: string | null };

const nextEvent = {
  PLAYOFFS: { key: 'roundOf16', label: 'выхода в 1/8 финала' },
  LAST_16: { key: 'quarterFinals', label: 'выхода в 1/4 финала' },
  QUARTER_FINALS: { key: 'semiFinals', label: 'выхода в 1/2 финала' },
  SEMI_FINALS: { key: 'final', label: 'выхода в финал' },
  FINAL: { key: 'champion', label: 'победы в турнире' },
} as const;

const probabilityFormat = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 1,
});

function bracketHref(mode: BracketMode, round?: Stage) {
  return `/leagues/cl?tab=bracket&bracket=${mode}${round ? '&stage=' + labels[round].slug : ''}`;
}

function BracketRounds({
  rounds,
  selectedStage,
  mode,
}: {
  rounds: readonly Round[];
  selectedStage: Stage;
  mode: BracketMode;
}) {
  return (
    <>
      <nav aria-label="Раунд плей-офф" className="flex flex-wrap gap-2 xl:hidden">
        {rounds.map(({ stage }) => (
          <Button
            asChild
            key={stage}
            size="lg"
            variant={stage === selectedStage ? 'secondary' : 'outline'}
            className="px-3"
          >
            <Link
              href={bracketHref(mode, stage)}
              prefetch={false}
              scroll={false}
              aria-current={stage === selectedStage ? 'page' : undefined}
            >
              {labels[stage].title}
            </Link>
          </Button>
        ))}
      </nav>
      <div
        className={cn(
          'grid gap-3',
          rounds.length === 5 ? 'xl:grid-cols-5' : 'xl:grid-cols-4',
        )}
      >
        {rounds.map(({ stage, content }) => (
          <section
            key={stage}
            aria-labelledby={`bracket-${labels[stage].slug}`}
            className={cn(
              'min-w-0 space-y-2',
              stage !== selectedStage && 'hidden xl:block',
            )}
          >
            <h3
              id={`bracket-${labels[stage].slug}`}
              className="text-body-sm font-semibold"
            >
              {labels[stage].title}
            </h3>
            {content}
          </section>
        ))}
      </div>
    </>
  );
}

function ScenarioClub({
  teamId,
  team,
  winner,
  probability,
  eventLabel,
}: {
  teamId: number;
  team: TeamInfo | undefined;
  winner: boolean;
  probability: number | undefined;
  eventLabel: string;
}) {
  const name = team?.shortName ?? `Клуб ${teamId}`;
  const chance =
    probability === undefined ? null : probabilityFormat.format(probability);
  return (
    <li
      className="flex min-w-0 items-center gap-2 px-3 py-2 text-body-sm
        has-[[data-favorite-team]]:bg-primary-soft"
    >
      <Link
        href={`/teams/${teamId}`}
        prefetch={false}
        className={cn(clubLinkClass, 'flex-1', winner && 'font-semibold')}
      >
        {team && <TeamLogo src={team.crest} name={name} size={20} />}
        <span className="min-w-0 wrap-anywhere">{name}</span>
        <FavoriteTeamMark teamId={teamId} />
      </Link>
      {winner && (
        <>
          <Check aria-hidden="true" className="size-3.5 shrink-0 text-win" />
          <span className="sr-only">Победитель пары в сценарии</span>
        </>
      )}
      {chance && (
        <span
          className="shrink-0 tabular-nums"
          title={`Шанс ${eventLabel} по всем прогонам`}
        >
          <span className="sr-only">Шанс {eventLabel} по всем прогонам </span>
          {chance}
        </span>
      )}
    </li>
  );
}

async function loadScenario(season: number) {
  const published = await getCurrentSeasonForecast('CL');
  if (
    published.status !== 'published' ||
    published.forecast.algorithm !== CHAMPIONS_LEAGUE_FORECAST_ALGORITHM ||
    published.forecast.inputSnapshot.season !== season
  )
    return null;
  const sample = replayPublishedChampionsLeagueScenario(published.forecast);
  return sample && { sample, published, forecast: published.forecast };
}

async function ScenarioBracket({
  season,
  requestedStage,
}: {
  season: number;
  requestedStage: Stage | undefined;
}) {
  let data;
  try {
    data = await loadScenario(season);
  } catch (error) {
    unstable_rethrow(error);
    console.error('Champions League scenario could not be loaded');
    return <ErrorState title="Не удалось загрузить сценарий плей-офф" />;
  }
  if (!data) return <EmptyState title="Сценарий плей-офф пока недоступен" />;

  const { sample, forecast, published } = data;
  const byTeamId = new Map(forecast.teams.map((team) => [team.teamId, team.events]));
  const stages = [
    { stage: 'PLAYOFFS', results: sample.playOff.ties.map(({ result }) => result) },
    { stage: 'LAST_16', results: sample.roundOf16.ties.map(({ result }) => result) },
    {
      stage: 'QUARTER_FINALS',
      results: sample.quarterFinals.ties.map(({ result }) => result),
    },
    {
      stage: 'SEMI_FINALS',
      results: sample.semiFinals.ties.map(({ result }) => result),
    },
    { stage: 'FINAL', results: [sample.final.result] },
  ] as const;
  const rounds = stages.map(({ stage, results }) => ({
    stage,
    content: (
      <ol className="space-y-2">
        {results.map(({ winnerTeamId, loserTeamId }) => (
          <li
            key={winnerTeamId}
            className="overflow-hidden rounded-lg border border-border bg-card"
          >
            <ul aria-label="Команды пары" className="divide-y divide-border">
              {[winnerTeamId, loserTeamId].map((teamId) => (
                <ScenarioClub
                  key={teamId}
                  teamId={teamId}
                  team={published.teamsById[teamId]}
                  winner={teamId === winnerTeamId}
                  probability={
                    byTeamId.get(teamId)?.[nextEvent[stage].key].probability
                  }
                  eventLabel={nextEvent[stage].label}
                />
              ))}
            </ul>
          </li>
        ))}
      </ol>
    ),
  }));
  return (
    <>
      <SeasonForecastFreshness
        code="CL"
        season={published.forecast.inputSnapshot.season}
        dataCutoff={published.dataCutoff}
        failure={published.failure}
      />
      <p className="text-body-sm text-muted-foreground">
        {forecast.scenarioSeed
          ? 'Выбран прогон с приоритетом команд с наибольшим шансом на титул.'
          : 'Пары и победители показаны для одного прогона модели.'}{' '}
        Проценты отражают шанс выйти в следующий раунд по всем прогонам. В финале
        показан шанс выиграть турнир.
      </p>
      <p className="text-caption text-muted-foreground">
        Данные до{' '}
        <LocalTime
          value={new Date(forecast.inputSnapshot.dataCutoffMs).toISOString()}
          options={{ dateStyle: 'medium', timeStyle: 'short' }}
        />
        {' · '}
        {forecast.inputSnapshot.runs.toLocaleString('ru-RU')} прогонов
      </p>
      <BracketRounds
        mode="scenario"
        rounds={rounds}
        selectedStage={requestedStage ?? 'PLAYOFFS'}
      />
    </>
  );
}

function PairAdvancement({
  first,
  firstTeamProbability,
  firstLegPlayed,
}: {
  first: Fixture;
  firstTeamProbability: number;
  firstLegPlayed: boolean;
}) {
  const firstPercent = Math.round(firstTeamProbability * 100);
  return (
    <div className="space-y-1 px-3 py-2 text-caption">
      <p className="font-semibold">Вероятность прохода</p>
      <dl className="space-y-1">
        {[
          {
            name: first.homeTeam?.shortName ?? 'Хозяева первого матча',
            percent: firstPercent,
          },
          {
            name: first.awayTeam?.shortName ?? 'Гости первого матча',
            percent: 100 - firstPercent,
          },
        ].map(({ name, percent }, index) => (
          <div key={index} className="flex items-baseline justify-between gap-2">
            <dt className="min-w-0 wrap-anywhere">{name}</dt>
            <dd className="shrink-0 font-semibold tabular-nums">{percent} %</dd>
          </div>
        ))}
      </dl>
      {firstLegPlayed && (
        <p className="text-muted-foreground">С учётом счёта первого матча</p>
      )}
    </div>
  );
}

async function ScheduledBracket({
  rounds,
  selectedStage,
}: {
  rounds: NonNullable<Awaited<ReturnType<typeof loadBracket>>>['rounds'];
  selectedStage: Stage;
}) {
  const pairs = rounds.flatMap(({ ties }) =>
    ties.flatMap(([first, second]) => (second ? [[first, second] as const] : [])),
  );
  await connection();
  const advancements = await getChampionsLeagueTieAdvancements(pairs);
  return (
    <BracketRounds
      mode="schedule"
      selectedStage={selectedStage}
      rounds={rounds.map(({ stage, ties }) => ({
        stage,
        content:
          ties.length === 0 ? (
            <p className="text-caption text-muted-foreground">
              Матчи пока не опубликованы
            </p>
          ) : (
            <ol className="space-y-2">
              {ties.map(([first, second]) => {
                const advancement = advancements[first.id];
                const probabilities = advancement?.probabilities;
                return (
                  <li
                    key={first.id}
                    className="divide-y divide-border overflow-hidden rounded-lg
                      border border-border bg-card"
                  >
                    <FixtureCard
                      match={first}
                      leg={second ? 'Первый матч' : undefined}
                    />
                    {second && <FixtureCard match={second} leg="Ответный матч" />}
                    {probabilities && (
                      <PairAdvancement
                        first={first}
                        firstTeamProbability={probabilities.firstTeam}
                        firstLegPlayed={advancement.firstLegPlayed}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          ),
      }))}
    />
  );
}

export async function ChampionsLeagueBracket({
  stage,
  mode,
}: {
  stage: string | string[] | undefined;
  mode: string | string[] | undefined;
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
  const { rounds, season, canShowScenario } = data;
  const firstPopulatedRound = rounds.find(({ ties }) => ties.length > 0);
  const showScenario =
    canShowScenario &&
    (mode === 'scenario' || (mode !== 'schedule' && !firstPopulatedRound));
  const activeMode = showScenario ? 'scenario' : 'schedule';
  const requestedStage = rounds.find(
    (round) => labels[round.stage].slug === stage,
  )?.stage;

  return (
    <div className="min-w-0 space-y-3">
      <p className="text-body-sm text-muted-foreground">
        Сезон {season}/{String(season + 1).slice(-2)}
      </p>
      {canShowScenario && (
        <nav aria-label="Вид сетки" className="flex flex-wrap gap-2">
          {(
            [
              { value: 'schedule', title: 'Расписание' },
              { value: 'scenario', title: 'Сценарий модели' },
            ] as const
          ).map(({ value, title }) => (
            <Button
              asChild
              key={value}
              size="lg"
              variant={value === activeMode ? 'secondary' : 'outline'}
              className="px-3"
            >
              <Link
                href={bracketHref(value, requestedStage)}
                prefetch={false}
                scroll={false}
                aria-current={value === activeMode ? 'page' : undefined}
              >
                {title}
              </Link>
            </Button>
          ))}
        </nav>
      )}
      {showScenario ? (
        <ScenarioBracket season={season} requestedStage={requestedStage} />
      ) : firstPopulatedRound ? (
        <ScheduledBracket
          rounds={rounds}
          selectedStage={requestedStage ?? firstPopulatedRound.stage}
        />
      ) : (
        <EmptyState title="Матчи плей-офф пока не опубликованы" />
      )}
    </div>
  );
}
