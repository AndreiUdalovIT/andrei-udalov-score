import { cookies } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { MatchRow } from '@/components/football/match-row';
import { PredictionLegend } from '@/components/football/prediction-legend';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import {
  competitionConfig,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import {
  browserTimeZoneCookie,
  calendarDayFormatter,
  isCalendarDay,
  shiftCalendarDay,
  utcMidnight,
} from '@/lib/football/calendar-day';

import { BrowserTimeZone } from '../../browser-time-zone';
import {
  LeagueMatchesNavigation,
  type LeagueMatchPeriod,
  type LeagueMatchView,
} from './league-matches-navigation';

const dateLabel = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

const weekLabel = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

type SearchValue = string | string[] | undefined;
type SeasonMatches = NonNullable<Awaited<ReturnType<typeof loadSeasonMatches>>>;

async function loadSeasonMatches(code: SiteCompetitionCode) {
  const { getCompetition, getCompetitionSeasons } =
    await import('@/server/queries/competitions');
  const [[season], competition] = await Promise.all([
    getCompetitionSeasons(code),
    getCompetition(code),
  ]);
  if (season === undefined) return null;

  const { getCompetitionMatchFeed } = await import('@/server/queries/matches');
  const matches = await getCompetitionMatchFeed(code, season);
  return { season, matches, currentRound: competition?.currentMatchday };
}

function selectRound(
  code: SiteCompetitionCode,
  data: SeasonMatches,
  round: SearchValue,
) {
  const stage =
    getCompetitionSeasonConfig(code, data.season)?.mainStage ??
    (code === 'CL' ? 'LEAGUE_STAGE' : 'REGULAR_SEASON');
  const byRound = new Map<number, typeof data.matches>();
  for (const match of data.matches) {
    const { matchday } = match;
    if (match.stage !== stage || matchday === null || matchday < 1) continue;

    const matches = byRound.get(matchday);
    if (matches) matches.push(match);
    else byRound.set(matchday, [match]);
  }

  const rounds = Array.from(byRound.keys()).sort((a, b) => a - b);
  const requestedRound =
    typeof round === 'string' && /^[1-9][0-9]*$/.test(round)
      ? Number(round)
      : undefined;
  const selectedRound =
    [requestedRound, data.currentRound].find(
      (candidate) => typeof candidate === 'number' && byRound.has(candidate),
    ) ?? rounds[0];

  return {
    matches: selectedRound === undefined ? [] : (byRound.get(selectedRound) ?? []),
    period:
      selectedRound === undefined
        ? null
        : {
            selected: String(selectedRound),
            options: rounds.map((value) => ({
              value: String(value),
              label: `Тур ${value}`,
            })),
          },
  };
}

function monday(day: string): string {
  const daysSinceMonday = (utcMidnight(day).getUTCDay() + 6) % 7;
  return shiftCalendarDay(day, -daysSinceMonday);
}

function selectWeek(
  days: Iterable<string>,
  week: SearchValue,
  today: string,
): LeagueMatchPeriod {
  const current = monday(today);
  const weeks = [current, ...Array.from(days, monday)].sort();
  const first = weeks[0] ?? current;
  const last = weeks.at(-1) ?? current;
  const requested = isCalendarDay(week) ? monday(week) : current;
  const selected = requested >= first && requested <= last ? requested : current;
  const options = [];
  for (let value = first; value <= last; value = shiftCalendarDay(value, 7)) {
    const end = shiftCalendarDay(value, 6);
    options.push({
      value,
      label: weekLabel.formatRange(utcMidnight(value), utcMidnight(end)),
    });
  }
  return { selected, options };
}

export async function LeagueMatches({
  code,
  view,
  round,
  week,
  team,
}: {
  code: SiteCompetitionCode;
  view: LeagueMatchView;
  round?: SearchValue;
  week?: SearchValue;
  team?: SearchValue;
}) {
  if (!process.env.DATABASE_URL) {
    return <EmptyState title="Данные матчей недоступны" />;
  }

  let data;
  try {
    data = await loadSeasonMatches(code);
  } catch (error) {
    unstable_rethrow(error);
    console.error('league matches could not be loaded');
    return <EmptyState title="Не удалось загрузить матчи" />;
  }

  if (!data || data.matches.length === 0) {
    return <EmptyState title="Матчи текущего сезона пока недоступны" />;
  }

  const teamNames = new Map<string, string>();
  for (const { homeTeam, awayTeam } of data.matches) {
    for (const participant of [homeTeam, awayTeam]) {
      if (participant) teamNames.set(String(participant.id), participant.shortName);
    }
  }
  const teams = Array.from(teamNames, ([value, label]) => ({ value, label })).sort(
    (a, b) => a.label.localeCompare(b.label, 'ru'),
  );
  const selectedTeam = typeof team === 'string' && teamNames.has(team) ? team : null;

  const cookieStore = await cookies();
  const stored = cookieStore.get(browserTimeZoneCookie)?.value;
  const formatter = calendarDayFormatter(stored);
  const roundSelection = view === 'rounds' ? selectRound(code, data, round) : null;
  let period: LeagueMatchPeriod | null = roundSelection?.period ?? null;
  const byDay = Map.groupBy(roundSelection?.matches ?? data.matches, (match) =>
    formatter.format(match.utcDate),
  );

  let visibleDays = Array.from(byDay);
  if (view === 'dates') {
    period = selectWeek(byDay.keys(), week, formatter.format(new Date()));
    const start = period.selected;
    const end = shiftCalendarDay(start, 7);
    visibleDays = visibleDays.filter(([day]) => day >= start && day < end);
  }

  if (selectedTeam !== null) {
    const teamId = Number(selectedTeam);
    visibleDays = visibleDays.map(([day, matches]) => [
      day,
      matches.filter(
        ({ homeTeam, awayTeam }) =>
          homeTeam?.id === teamId || awayTeam?.id === teamId,
      ),
    ]);
    visibleDays = visibleDays.filter(([, matches]) => matches.length > 0);
  }

  return (
    <div className="min-w-0 space-y-3">
      <BrowserTimeZone stored={stored} />
      <LeagueMatchesNavigation
        slug={competitionConfig[code].slug}
        view={view}
        period={period}
        team={selectedTeam}
        teams={teams}
      />
      {visibleDays.length === 0 && (
        <EmptyState
          title={
            period && selectedTeam !== null
              ? 'У выбранной команды нет матчей за этот период'
              : view === 'dates'
                ? 'На этой неделе нет матчей'
                : 'Матчи по турам пока недоступны'
          }
        />
      )}
      {visibleDays.some(([, matches]) =>
        matches.some((match) => match.prediction),
      ) && <PredictionLegend />}
      {visibleDays.map(([day, matches]) => (
        <div
          key={day}
          className="overflow-hidden rounded-lg border border-border bg-card"
        >
          <h3
            className="border-b border-border px-3 py-2 text-body-sm font-semibold
              capitalize sm:px-4"
          >
            <time dateTime={day}>{dateLabel.format(utcMidnight(day))}</time>
          </h3>
          <ul className="divide-y divide-border">
            {matches.map((match) => (
              <li key={match.id}>
                <MatchRow
                  id={match.id}
                  status={match.status}
                  kickoff={match.utcDate.toISOString()}
                  homeTeam={match.homeTeam}
                  awayTeam={match.awayTeam}
                  homeGoals={match.homeGoals}
                  awayGoals={match.awayGoals}
                  prediction={match.prediction}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
