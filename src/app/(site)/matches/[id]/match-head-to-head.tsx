import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';

import { ErrorState } from '@/components/common/error-state';
import { LocalTime } from '@/components/common/local-time';
import type { matches } from '@/server/db/schema';
import { getHeadToHead } from '@/server/queries/matches';

type HeadToHeadFixture = Pick<
  typeof matches.$inferSelect,
  'homeTeamId' | 'awayTeamId' | 'utcDate'
>;
const matchDate: Intl.DateTimeFormatOptions = { dateStyle: 'medium' };

export async function MatchHeadToHead({
  match,
  homeName,
  awayName,
}: {
  match: HeadToHeadFixture;
  homeName: string;
  awayName: string;
}) {
  const { homeTeamId, awayTeamId, utcDate } = match;
  if (homeTeamId === null || awayTeamId === null || homeTeamId === awayTeamId)
    return null;

  let meetings;
  try {
    meetings = await getHeadToHead(homeTeamId, awayTeamId, utcDate);
  } catch (error) {
    unstable_rethrow(error);
    console.error('head-to-head matches could not be loaded');
    return (
      <ErrorState
        title="Не удалось загрузить личные встречи"
        text="Попробуйте обновить страницу позже."
      />
    );
  }

  return (
    <section
      aria-labelledby="head-to-head-title"
      className="space-y-4 rounded-lg border border-border bg-card p-4 sm:p-6"
    >
      <h2 id="head-to-head-title" className="text-h2">
        Личные встречи
      </h2>
      {meetings.games.length === 0 ? (
        <p className="text-body-sm text-muted-foreground">
          В базе нет завершённых встреч этих команд до матча.
        </p>
      ) : (
        <>
          <p className="text-caption text-muted-foreground">
            Матчей в выборке — {meetings.games.length}. Счёт за 90 минут.
          </p>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div className="min-w-0 space-y-0.5 rounded-md bg-muted/50 p-2 sm:p-3">
              <dt className="text-caption wrap-anywhere text-muted-foreground">
                Победы {homeName}
              </dt>
              <dd className="text-score tabular-nums">{meetings.summary.home}</dd>
            </div>
            <div className="min-w-0 space-y-0.5 rounded-md bg-muted/50 p-2 sm:p-3">
              <dt className="text-caption text-muted-foreground">Ничьи</dt>
              <dd className="text-score tabular-nums">{meetings.summary.draw}</dd>
            </div>
            <div className="min-w-0 space-y-0.5 rounded-md bg-muted/50 p-2 sm:p-3">
              <dt className="text-caption wrap-anywhere text-muted-foreground">
                Победы {awayName}
              </dt>
              <dd className="text-score tabular-nums">{meetings.summary.away}</dd>
            </div>
          </dl>
          <ol
            className="divide-y divide-border overflow-hidden rounded-md border
              border-border"
          >
            {meetings.games.map((game) => (
              <li key={game.id}>
                <Link
                  href={`/matches/${game.id}`}
                  prefetch={false}
                  className="block space-y-2 p-3 hover:bg-muted/50
                    focus-visible:ring-2 focus-visible:ring-ring
                    focus-visible:ring-inset"
                >
                  <span
                    className="flex flex-wrap justify-between gap-x-3 gap-y-1
                      text-caption text-muted-foreground"
                  >
                    <LocalTime value={game.kickoff} options={matchDate} />
                    <span>{game.competition}</span>
                  </span>
                  <span
                    className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]
                      items-center gap-2 text-body-sm sm:gap-4"
                  >
                    <span className="text-right wrap-anywhere">{game.home}</span>
                    <span className="font-semibold whitespace-nowrap tabular-nums">
                      <span className="sr-only">Счёт </span>
                      {game.homeGoals} : {game.awayGoals}
                    </span>
                    <span className="wrap-anywhere">{game.away}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
