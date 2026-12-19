import { unstable_rethrow } from 'next/navigation';

import { ErrorState } from '@/components/common/error-state';
import type { SiteCompetitionCode } from '@/lib/config/competitions';
import { getTeamSeasonAccuracy } from '@/server/queries/accuracy-metrics';
import { getCompetitionSeasons } from '@/server/queries/competitions';

import {
  selectCompareStatCompetitions,
  type CompareTeam,
} from './compare-selection';
import { CompareTableTeamHeader } from './compare-table-team-header';

const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 0,
});
const score = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

async function loadAccuracy(teamId: number, code: SiteCompetitionCode | null) {
  if (!code) return null;
  const [season] = await getCompetitionSeasons(code);
  if (season === undefined) return null;
  const { sampleSize, correctCount, accuracy, brierScore, tournamentBrierScore } =
    await getTeamSeasonAccuracy(teamId, code, season);
  return {
    code,
    season,
    sampleSize,
    correctCount,
    accuracy,
    brierScore,
    tournamentBrierScore,
  };
}

type Accuracy = Awaited<ReturnType<typeof loadAccuracy>>;

function AccuracyValue({ result }: { result: Accuracy }) {
  if (!result) return <span className="text-muted-foreground">Нет данных</span>;
  if (result.accuracy === null)
    return <span className="text-muted-foreground">Нет оценённых матчей</span>;
  return (
    <>
      <span className="block font-semibold">{percent.format(result.accuracy)}</span>
      <span className="block text-caption text-muted-foreground">
        {result.correctCount} из {result.sampleSize}
      </span>
    </>
  );
}

function formatBrier(value: number | null | undefined) {
  return value == null ? '—' : score.format(value);
}

export async function CompareAccuracy({
  teamA,
  teamB,
}: {
  teamA: CompareTeam;
  teamB: CompareTeam;
}) {
  let a: Accuracy;
  let b: Accuracy;
  try {
    const [codeA, codeB] = selectCompareStatCompetitions(
      teamA.competitions,
      teamB.competitions,
    );
    [a, b] = await Promise.all([
      loadAccuracy(teamA.id, codeA),
      loadAccuracy(teamB.id, codeB),
    ]);
  } catch (error) {
    unstable_rethrow(error);
    console.error('compare prediction accuracy could not be loaded');
    return <ErrorState title="Не удалось загрузить точность прогнозов" />;
  }

  return (
    <section
      aria-labelledby="compare-accuracy-heading"
      className="min-w-0 overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className="space-y-1 p-4 sm:px-6">
        <h2 id="compare-accuracy-heading" className="text-h2 font-semibold">
          Точность модели по командам
        </h2>
        <p className="text-body-sm text-muted-foreground">
          Завершённые матчи текущего сезона с опубликованным до начала игры
          прогнозом.
        </p>
      </div>
      <table className="w-full table-fixed text-body-sm tabular-nums">
        <caption className="sr-only">Сравнение точности прогнозов</caption>
        <colgroup>
          <col />
          <col className="w-[36%]" />
          <col />
        </colgroup>
        <thead className="border-t border-border">
          <tr>
            <CompareTableTeamHeader team={teamA} side="a" context={a} />
            <th scope="col" className="text-caption text-muted-foreground">
              Показатель
            </th>
            <CompareTableTeamHeader team={teamB} side="b" context={b} />
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-border">
            <td className="px-2 py-3 text-right wrap-anywhere sm:px-4">
              <AccuracyValue result={a} />
            </td>
            <th
              scope="row"
              className="px-1 py-3 text-center text-caption font-medium
                text-muted-foreground"
            >
              Угаданные исходы
            </th>
            <td className="px-2 py-3 wrap-anywhere sm:px-4">
              <AccuracyValue result={b} />
            </td>
          </tr>
          <tr className="border-t border-border">
            <td className="px-2 py-3 text-right font-semibold sm:px-4">
              {formatBrier(a?.brierScore)}
            </td>
            <th
              scope="row"
              className="px-1 py-3 text-center text-caption font-medium
                text-muted-foreground"
            >
              Brier score
            </th>
            <td className="px-2 py-3 font-semibold sm:px-4">
              {formatBrier(b?.brierScore)}
            </td>
          </tr>
          <tr className="border-t border-border">
            <td className="px-2 py-3 text-right text-muted-foreground sm:px-4">
              {formatBrier(a?.tournamentBrierScore)}
            </td>
            <th
              scope="row"
              className="px-1 py-3 text-center text-caption font-medium
                text-muted-foreground"
            >
              Brier по турниру
            </th>
            <td className="px-2 py-3 text-muted-foreground sm:px-4">
              {formatBrier(b?.tournamentBrierScore)}
            </td>
          </tr>
        </tbody>
      </table>
      <p
        className="border-t border-border px-4 py-3 text-caption
          text-muted-foreground sm:px-6"
      >
        Brier score оценивает ошибку вероятностей П1, Х и П2. Меньше — лучше. Равные
        вероятности дают 0,667. При оценке качества учитывайте размер выборки.
      </p>
    </section>
  );
}
