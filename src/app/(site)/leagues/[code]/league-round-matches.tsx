import { cookies } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { MatchRow } from '@/components/football/match-row';
import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import {
  competitionConfig,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import {
  browserTimeZoneCookie,
  calendarDayFormatter,
  utcMidnight,
} from '@/lib/football/calendar-day';

import { BrowserTimeZone } from '../../browser-time-zone';
import { LeagueRoundNavigation } from './league-round-navigation';

const dateLabel = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

async function loadSeasonMatches(code: SiteCompetitionCode) {
  const { getCompetition, getCompetitionSeasons } =
    await import('@/server/queries/competitions');
  const [[season], competition] = await Promise.all([
    getCompetitionSeasons(code),
    getCompetition(code),
  ]);
  if (season === undefined) return null;

  const { getCompetitionMatches } = await import('@/server/queries/matches');
  const matches = await getCompetitionMatches(code, season);
  return { season, matches, currentRound: competition?.currentMatchday };
}

export async function LeagueRoundMatches({
  code,
  round,
}: {
  code: SiteCompetitionCode;
  round: string | string[] | undefined;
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

  if (!data) return <EmptyState title="Матчи текущего сезона пока недоступны" />;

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

  if (selectedRound === undefined) {
    return <EmptyState title="Матчи текущего сезона пока недоступны" />;
  }

  const cookieStore = await cookies();
  const stored = cookieStore.get(browserTimeZoneCookie)?.value;
  const formatter = calendarDayFormatter(stored);
  const byDay = Map.groupBy(byRound.get(selectedRound) ?? [], (match) =>
    formatter.format(match.utcDate),
  );

  return (
    <div className="min-w-0 space-y-3">
      <BrowserTimeZone stored={stored} />
      <LeagueRoundNavigation
        slug={competitionConfig[code].slug}
        rounds={rounds}
        selectedRound={selectedRound}
      />
      {Array.from(byDay, ([day, matches]) => (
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
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
