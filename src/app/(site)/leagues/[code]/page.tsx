import { Check, ChevronDown } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, unstable_rethrow } from 'next/navigation';
import { Suspense } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { SeasonForecastPanel } from '@/components/football/season-forecast-panel';
import {
  SeasonForecastUnavailable,
  SeasonForecastUpdateNotice,
} from '@/components/football/season-forecast-unavailable';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  getCompetitionTabs,
  type CompetitionTab,
} from '@/lib/config/competition-seasons';
import {
  competitionConfig,
  findSiteCompetitionBySlug,
  siteCompetitionCodes,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import { isCalendarDay } from '@/lib/football/calendar-day';

import { RememberLeague } from '../remember-league';
import { ChampionsLeagueBracket } from './champions-league-bracket';
import { CurrentScorers } from './current-scorers';
import { CurrentStandings } from './current-standings';
import { LeagueChartHistory } from './league-chart-history';
import { LeagueMatches } from './league-matches';
import { StandingsVenueControl } from './standings-venue-control';

export const metadata: Metadata = { title: 'Лига' };

async function PublishedSeasonForecast({ code }: { code: SiteCompetitionCode }) {
  if (!process.env.DATABASE_URL) {
    return <EmptyState title="Данные прогноза недоступны" />;
  }

  let published;
  try {
    const { getCurrentSeasonForecast } =
      await import('@/server/queries/season-forecasts');
    published = await getCurrentSeasonForecast(code);
  } catch (error) {
    unstable_rethrow(error);
    console.error('season forecast could not be loaded');
    return <EmptyState title="Не удалось загрузить прогноз сезона" />;
  }

  if (published.status === 'unpublished') {
    return (
      <SeasonForecastUnavailable
        competitionCode={code}
        failure={published.failure}
      />
    );
  }

  return (
    <div className="space-y-3">
      {published.failure && (
        <SeasonForecastUpdateNotice failure={published.failure} />
      )}
      <SeasonForecastPanel
        key={published.id}
        published={published.forecast}
        teamsById={published.teamsById}
      />
    </div>
  );
}

const defaultLeagueTab: CompetitionTab = 'table';

async function LeagueContent({
  params,
  searchParams,
}: PageProps<'/leagues/[code]'>) {
  const { code: slug } = await params;
  const code = findSiteCompetitionBySlug(slug);
  if (code === undefined) notFound();

  const query = await searchParams;
  const { tab, venue, round, view, week, team, stage, bracket } = query;
  const matchView = view === 'dates' ? 'dates' : 'rounds';
  const matchesQuery =
    matchView === 'dates'
      ? `?tab=matches&view=dates${isCalendarDay(week) ? `&week=${week}` : ''}`
      : '?tab=matches';
  const currentMatchesQuery = new URLSearchParams(matchesQuery);
  if (
    matchView === 'rounds' &&
    typeof round === 'string' &&
    /^[1-9]\d*$/.test(round)
  ) {
    currentMatchesQuery.set('round', round);
  }
  if (typeof team === 'string' && /^[1-9]\d*$/.test(team)) {
    currentMatchesQuery.set('team', team);
  }
  const currentMatchesTabQuery = `?${currentMatchesQuery}`;
  const standingsVenue = venue === 'home' || venue === 'away' ? venue : 'all';
  const tabs = getCompetitionTabs(code);
  const activeTab =
    tabs.find(({ value }) => value === tab)?.value ?? defaultLeagueTab;
  const tabQuery = activeTab === 'matches' ? matchesQuery : `?tab=${activeTab}`;
  const heading = tabs.find(({ value }) => value === activeTab)?.label;
  const headingId =
    activeTab === 'forecast' ? 'season-forecast-heading' : 'league-section-heading';

  return (
    <div className="space-y-4 py-6">
      <RememberLeague slug={slug} />
      <DropdownMenu>
        <h1 aria-labelledby="league-title" className="text-h1 font-semibold">
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="lg"
              className="-ml-2 px-2 text-h1 font-semibold text-foreground"
            >
              <span id="league-title">{competitionConfig[code].label}</span>
              <ChevronDown aria-hidden="true" className="text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
        </h1>
        <DropdownMenuContent className="w-64">
          {siteCompetitionCodes.map((candidate) => {
            const league = competitionConfig[candidate];
            const current = candidate === code;
            const keepTab =
              activeTab !== defaultLeagueTab &&
              getCompetitionTabs(candidate).some(({ value }) => value === activeTab);

            const query =
              current && activeTab === 'matches'
                ? currentMatchesTabQuery
                : activeTab === 'table' && standingsVenue !== 'all'
                  ? `?tab=table&venue=${standingsVenue}`
                  : keepTab
                    ? tabQuery
                    : '';

            return (
              <DropdownMenuItem key={candidate} asChild className="min-h-11 px-2">
                <Link
                  href={`/leagues/${league.slug}${query}`}
                  aria-current={current ? 'page' : undefined}
                  prefetch={false}
                >
                  {league.label}
                  {current && (
                    <Check aria-hidden="true" className="ml-auto text-primary" />
                  )}
                </Link>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      <nav
        aria-label="Вкладки лиги"
        className="flex flex-wrap gap-x-1 border-b border-border"
      >
        {tabs.map(({ value, label }) => (
          <Link
            key={value}
            href={`/leagues/${slug}${value === 'matches' ? currentMatchesTabQuery : `?tab=${value}`}`}
            aria-current={activeTab === value ? 'page' : undefined}
            prefetch={false}
            scroll={false}
            className="inline-flex min-h-11 items-center border-b-2
              border-transparent px-2 text-body font-medium text-muted-foreground
              hover:text-foreground focus-visible:outline-2
              focus-visible:-outline-offset-2 focus-visible:outline-ring
              aria-[current=page]:border-primary aria-[current=page]:text-foreground"
          >
            {label}
          </Link>
        ))}
      </nav>

      <section aria-labelledby={headingId} className="space-y-3">
        <h2 id={headingId} className="text-h2 font-semibold">
          {heading}
        </h2>
        {activeTab === 'table' ? (
          <>
            <StandingsVenueControl slug={slug} venue={standingsVenue} />
            <Suspense
              key={`${code}:${standingsVenue}`}
              fallback={
                <p className="text-body-sm text-muted-foreground">
                  Загружаем таблицу…
                </p>
              }
            >
              <CurrentStandings code={code} venue={standingsVenue} />
            </Suspense>
          </>
        ) : activeTab === 'matches' ? (
          <Suspense
            fallback={
              <p className="text-body-sm text-muted-foreground">Загружаем матчи…</p>
            }
          >
            <LeagueMatches
              code={code}
              view={matchView}
              round={round}
              week={week}
              team={team}
            />
          </Suspense>
        ) : activeTab === 'scorers' ? (
          <Suspense
            fallback={
              <p className="text-body-sm text-muted-foreground">
                Загружаем бомбардиров…
              </p>
            }
          >
            <CurrentScorers code={code} />
          </Suspense>
        ) : activeTab === 'charts' ? (
          <Suspense
            fallback={
              <p className="text-body-sm text-muted-foreground">
                Загружаем историю таблицы…
              </p>
            }
          >
            <LeagueChartHistory code={code} query={query} />
          </Suspense>
        ) : activeTab === 'forecast' ? (
          <Suspense
            fallback={
              <p className="text-body-sm text-muted-foreground">
                Загружаем прогноз…
              </p>
            }
          >
            <PublishedSeasonForecast code={code} />
          </Suspense>
        ) : (
          <Suspense
            fallback={
              <p className="text-body-sm text-muted-foreground">
                Загружаем матчи плей-офф…
              </p>
            }
          >
            <ChampionsLeagueBracket stage={stage} mode={bracket} />
          </Suspense>
        )}
      </section>
    </div>
  );
}

export default function LeaguePage(props: PageProps<'/leagues/[code]'>) {
  return (
    <Suspense>
      <LeagueContent {...props} />
    </Suspense>
  );
}
