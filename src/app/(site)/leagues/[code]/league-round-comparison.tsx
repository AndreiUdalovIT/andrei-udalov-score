import type { LeagueTrendSeries } from './league-trend-chart';

const statistics = [
  { key: 'position', label: 'Место' },
  { key: 'points', label: 'Очки' },
  { key: 'playedGames', label: 'Матчи' },
  { key: 'won', label: 'Победы' },
  { key: 'draw', label: 'Ничьи' },
  { key: 'lost', label: 'Поражения' },
  { key: 'goalsFor', label: 'Забито' },
  { key: 'goalsAgainst', label: 'Пропущено' },
  { key: 'goalDifference', label: 'Разница голов' },
] as const;

const signedNumber = new Intl.NumberFormat('ru-RU', {
  signDisplay: 'exceptZero',
});

export function LeagueRoundComparison({
  series,
  roundIndex,
}: {
  series: readonly LeagueTrendSeries[];
  roundIndex: number;
}) {
  const columns = series.map(({ team, rounds }) => {
    const point = rounds[roundIndex];

    return {
      team,
      values: point
        ? {
            ...point,
            goalDifference: signedNumber.format(point.goalsFor - point.goalsAgainst),
          }
        : null,
    };
  });

  return (
    <details className="rounded-md border border-border">
      <summary className="cursor-pointer px-3 py-2 text-body-sm font-semibold">
        Сравнение команд за тур {roundIndex + 1}
      </summary>
      {columns.some(({ values }) => values !== null) ? (
        <table className="w-full table-fixed text-body-sm tabular-nums">
          <caption className="sr-only">
            Сравнение команд за тур {roundIndex + 1}
          </caption>
          <thead>
            <tr className="border-t border-border">
              <th
                scope="col"
                className="w-2/5 px-2 py-2 text-left font-medium
                  text-muted-foreground"
              >
                Показатель
              </th>
              {columns.map(({ team }) => (
                <th
                  key={team.id}
                  scope="col"
                  className="px-2 py-2 text-center font-medium wrap-break-word"
                >
                  {team.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {statistics.map(({ key, label }) => (
              <tr key={key} className="border-t border-border">
                <th scope="row" className="px-2 py-1.5 text-left font-medium">
                  {label}
                </th>
                {columns.map(({ team, values }) => (
                  <td key={team.id} className="px-2 py-1.5 text-center">
                    {values ? (
                      values[key]
                    ) : (
                      <>
                        <span aria-hidden="true" className="text-muted-foreground">
                          —
                        </span>
                        <span className="sr-only">Нет данных</span>
                      </>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p
          className="border-t border-border px-3 py-2 text-body-sm
            text-muted-foreground"
        >
          За этот тур нет данных для обеих команд.
        </p>
      )}
    </details>
  );
}
