import Link from 'next/link';

import { TeamLogo } from '@/components/football/team-logo';
import { competitionConfig } from '@/lib/config/competitions';
import { cn } from '@/lib/utils';
import type { TournamentAccuracy } from '@/server/queries/accuracy-metrics';

import { accuracyHref, type AccuracySelection } from './accuracy-selection';

const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 1,
});
const score = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});
const periodLabels = {
  d7: 'За последние 7 дней',
  d30: 'За последние 30 дней',
  season: 'За текущий сезон каждого турнира',
};
const headers = ['Матчей', 'Угадано', '%', 'Brier'];

function AccuracyCells({
  sampleSize,
  correctCount,
  accuracy,
  brierScore,
}: TournamentAccuracy['total']) {
  const values = [
    sampleSize,
    sampleSize === 0 ? null : correctCount,
    accuracy === null ? null : percent.format(accuracy),
    brierScore === null ? null : score.format(brierScore),
  ];
  return values.map((value, index) => (
    <td
      key={headers[index]}
      className="border-t border-border px-2 py-2 text-center"
    >
      {value === null ? (
        <>
          <span aria-hidden="true" className="text-muted-foreground">
            —
          </span>
          <span className="sr-only">Нет данных</span>
        </>
      ) : (
        value
      )}
    </td>
  ));
}

export function AccuracyTournamentTable({
  selection,
  accuracy,
}: {
  selection: AccuracySelection;
  accuracy: TournamentAccuracy;
}) {
  return (
    <section
      aria-label="По турнирам"
      className="min-w-0 overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className="space-y-1 px-3 py-3 sm:px-4 sm:py-4">
        <h3 className="text-h3 font-semibold">По турнирам</h3>
        <p className="text-body-sm text-muted-foreground">
          {periodLabels[selection.period]}
        </p>
      </div>
      <div
        role="region"
        aria-label="Прокрутка таблицы точности"
        tabIndex={0}
        className="relative isolate max-w-full overflow-x-auto overscroll-x-contain
          focus-visible:outline-2 focus-visible:-outline-offset-2
          focus-visible:outline-ring"
      >
        <table
          className="w-full min-w-110 table-fixed border-separate border-spacing-0
            text-body-sm tabular-nums"
        >
          <caption className="sr-only">Точность по турнирам</caption>
          <thead className="text-caption text-muted-foreground">
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 w-36 border-t border-border bg-card
                  px-3 py-2 text-left font-medium sm:w-44 sm:px-4"
              >
                Турнир
              </th>
              {headers.map((header) => (
                <th
                  scope="col"
                  key={header}
                  className="border-t border-border px-1 py-2 text-center
                    font-medium"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {accuracy.competitions.map(({ code, emblem, ...values }) => {
              const selected = selection.competition === code;
              const label = competitionConfig[code].label;
              return (
                <tr key={code} className={cn(selected && 'bg-primary-soft')}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 border-t border-border bg-card p-0
                      text-left font-medium"
                  >
                    <Link
                      href={accuracyHref({ ...selection, competition: code })}
                      aria-label={label}
                      aria-current={selected ? 'page' : undefined}
                      prefetch={false}
                      scroll={false}
                      className={cn(
                        `flex min-h-11 items-center gap-2 px-3 py-2 hover:bg-muted
                        focus-visible:outline-2 focus-visible:-outline-offset-2
                        focus-visible:outline-ring sm:px-4`,
                        selected && 'bg-primary-soft font-semibold text-primary',
                      )}
                    >
                      <TeamLogo src={emblem} name={label} size={20} />
                      <span className="min-w-0 wrap-break-word">{label}</span>
                    </Link>
                  </th>
                  <AccuracyCells {...values} />
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-muted font-semibold">
              <th
                scope="row"
                className="sticky left-0 z-10 border-t border-border bg-muted p-0
                  text-left"
              >
                <Link
                  href={accuracyHref({ ...selection, competition: null })}
                  aria-current={selection.competition === null ? 'page' : undefined}
                  prefetch={false}
                  scroll={false}
                  className="flex min-h-11 items-center px-3 py-2 hover:text-primary
                    focus-visible:outline-2 focus-visible:-outline-offset-2
                    focus-visible:outline-ring sm:px-4"
                >
                  Все турниры
                </Link>
              </th>
              <AccuracyCells {...accuracy.total} />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
