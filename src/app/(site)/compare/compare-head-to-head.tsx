import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { HeadToHeadList } from '@/components/football/head-to-head-list';
import { getHeadToHead } from '@/server/queries/matches';

import type { CompareTeam } from './compare-selection';

export async function CompareHeadToHead({
  teamA,
  teamB,
}: {
  teamA: CompareTeam;
  teamB: CompareTeam;
}) {
  let meetings;
  try {
    meetings = await getHeadToHead(teamA.id, teamB.id);
  } catch (error) {
    unstable_rethrow(error);
    console.error('compare head-to-head matches could not be loaded');
    return <ErrorState title="Не удалось загрузить личные встречи" />;
  }

  const outcomes = [
    {
      label: `Победы ${teamA.shortName}`,
      count: meetings.summary.home,
      color: 'bg-team-a',
    },
    { label: 'Ничьи', count: meetings.summary.draw, color: 'bg-chart-draw' },
    {
      label: `Победы ${teamB.shortName}`,
      count: meetings.summary.away,
      color: 'bg-team-b',
    },
  ];

  return (
    <section
      aria-labelledby="compare-head-to-head-heading"
      className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-4
        sm:p-6"
    >
      <div className="space-y-1">
        <h2 id="compare-head-to-head-heading" className="text-h2 font-semibold">
          Личные встречи
        </h2>
        <p className="text-body-sm text-muted-foreground">
          До пяти последних завершённых матчей из доступных данных. Счёт за 90 минут.
        </p>
      </div>
      {meetings.games.length === 0 ? (
        <EmptyState variant="dashed" title="Встреч в доступных данных нет" />
      ) : (
        <>
          <dl
            aria-label="Баланс личных встреч"
            className="grid grid-cols-3 gap-2 text-center"
          >
            {outcomes.map(({ label, count, color }) => (
              <div
                key={color}
                className="flex min-w-0 flex-col gap-1 rounded-md bg-muted/50 p-2
                  sm:p-3"
              >
                <dt
                  className="flex flex-wrap items-center justify-center gap-1
                    text-caption text-muted-foreground"
                >
                  <span
                    className={`size-2 shrink-0 rounded-sm ${color}`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 wrap-anywhere">{label}</span>
                </dt>
                <dd className="mt-auto text-score tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
          <div
            className="flex h-1.5 gap-0.5 overflow-hidden rounded-full"
            aria-hidden="true"
          >
            {outcomes
              .filter(({ count }) => count > 0)
              .map(({ count, color }) => (
                <span key={color} className={color} style={{ flexGrow: count }} />
              ))}
          </div>
          <dl
            className="flex flex-wrap items-baseline justify-between gap-2
              text-body-sm"
          >
            <dt className="text-muted-foreground">
              Голы · {teamA.shortName} — {teamB.shortName}
            </dt>
            <dd className="font-semibold tabular-nums">
              {meetings.goals.home} : {meetings.goals.away}
            </dd>
          </dl>
          <HeadToHeadList games={meetings.games} />
        </>
      )}
    </section>
  );
}
