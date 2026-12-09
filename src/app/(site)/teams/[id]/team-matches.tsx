import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LocalTime } from '@/components/common/local-time';
import { MatchRow } from '@/components/football/match-row';
import { statusKind } from '@/components/football/match-status';
import { PredictionLegend } from '@/components/football/prediction-legend';
import { Button } from '@/components/ui/button';
import { competitionConfig, siteCompetitionCodes } from '@/lib/config/competitions';
import { getTeamMatchFeed } from '@/server/queries/matches';
import { getTeamCurrentCompetitions } from '@/server/queries/teams';

const matchViews = [
  { value: 'schedule', label: 'Расписание' },
  { value: 'results', label: 'Результаты' },
] as const;

type MatchView = (typeof matchViews)[number]['value'];

const matchDateOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
} as const satisfies Intl.DateTimeFormatOptions;

function matchesHref(teamId: number, view: MatchView, competition: string | null) {
  const params = new URLSearchParams({ tab: 'matches' });
  if (competition) params.set('comp', competition);
  if (view === 'results') params.set('view', view);
  return `/teams/${teamId}?${params}`;
}

function MatchFilterLink({
  href,
  active,
  label,
}: {
  href: string;
  active: boolean;
  label: string;
}) {
  return (
    <Button
      asChild
      size="lg"
      variant={active ? 'secondary' : 'outline'}
      className="px-3"
    >
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        prefetch={false}
        scroll={false}
      >
        {label}
      </Link>
    </Button>
  );
}

export async function TeamMatches({
  teamId,
  competition,
  view,
}: {
  teamId: number;
  competition: string | string[] | undefined;
  view: string | string[] | undefined;
}) {
  const selectedView = view === 'results' ? 'results' : 'schedule';
  const showResults = selectedView === 'results';

  let competitions;
  let selectedCompetition;
  let matches;
  try {
    const current = await getTeamCurrentCompetitions(teamId);
    competitions = siteCompetitionCodes.flatMap((code) => {
      const row = current.find((entry) => entry.code === code);
      return row ? [{ code, season: row.season, ...competitionConfig[code] }] : [];
    });
    selectedCompetition = competitions.find(({ slug }) => slug === competition);
    matches = await getTeamMatchFeed(
      teamId,
      selectedCompetition
        ? [{ code: selectedCompetition.code, season: selectedCompetition.season }]
        : competitions.map(({ code, season }) => ({ code, season })),
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error('team matches could not be loaded');
    return <ErrorState title="Не удалось загрузить матчи команды" />;
  }

  const visible = matches.filter(({ status }) => {
    const kind = statusKind(status);
    return (kind === 'finished' || kind === 'cancelled') === showResults;
  });
  const fixtures = showResults ? visible.toReversed() : visible;
  const slug = selectedCompetition?.slug ?? null;

  return (
    <section aria-labelledby="team-matches-heading" className="min-w-0 space-y-3">
      <h2 id="team-matches-heading" className="text-h2 font-semibold">
        Матчи
      </h2>
      <nav aria-label="Расписание и результаты" className="flex flex-wrap gap-2">
        {matchViews.map(({ value, label }) => (
          <MatchFilterLink
            key={value}
            href={matchesHref(teamId, value, slug)}
            active={selectedView === value}
            label={label}
          />
        ))}
      </nav>
      {competitions.length > 1 && (
        <nav aria-label="Турнир матчей команды" className="flex flex-wrap gap-2">
          <MatchFilterLink
            href={matchesHref(teamId, selectedView, null)}
            active={slug === null}
            label="Все турниры"
          />
          {competitions.map(({ slug: option, label }) => (
            <MatchFilterLink
              key={option}
              href={matchesHref(teamId, selectedView, option)}
              active={slug === option}
              label={label}
            />
          ))}
        </nav>
      )}
      {fixtures.length === 0 ? (
        <EmptyState
          title={
            showResults
              ? 'Пока нет результатов матчей'
              : 'В расписании пока нет матчей'
          }
        />
      ) : (
        <>
          {fixtures.some(({ prediction }) => prediction) && <PredictionLegend />}
          <ul
            className="divide-y divide-border overflow-hidden rounded-lg border
              border-border bg-card"
          >
            {fixtures.map((match) => {
              const kickoff = match.utcDate.toISOString();
              const label = competitions.find(
                ({ code }) => code === match.competition.code,
              )?.label;
              return (
                <li key={match.id}>
                  <div
                    className="flex flex-wrap items-baseline gap-x-2 px-3 pt-2
                      text-caption text-muted-foreground sm:px-4"
                  >
                    <LocalTime
                      value={kickoff}
                      options={matchDateOptions}
                      className="capitalize"
                    />
                    {!selectedCompetition && label && (
                      <span>
                        <span aria-hidden="true">· </span>
                        {label}
                      </span>
                    )}
                  </div>
                  <MatchRow
                    id={match.id}
                    status={match.status}
                    kickoff={kickoff}
                    homeTeam={match.homeTeam}
                    awayTeam={match.awayTeam}
                    homeGoals={match.homeGoals}
                    awayGoals={match.awayGoals}
                    prediction={match.prediction}
                  />
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
