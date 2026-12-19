import { unstable_rethrow } from 'next/navigation';
import { connection } from 'next/server';

import { ErrorState } from '@/components/common/error-state';
import type { SiteCompetitionCode } from '@/lib/config/competitions';
import type { RegularizedVenueStrength } from '@/lib/model/regularized-strengths';
import { cn } from '@/lib/utils';
import { getCompetitionSeasons } from '@/server/queries/competitions';
import { getCompetitionStrengths } from '@/server/queries/strengths';

import {
  selectCompareStatCompetitions,
  type CompareTeam,
} from './compare-selection';
import { CompareTableTeamHeader } from './compare-table-team-header';

async function loadStrengths(code: SiteCompetitionCode | null, before: Date) {
  if (!code) return null;
  const [season] = await getCompetitionSeasons(code);
  if (season === undefined) return null;

  const strengths = await getCompetitionStrengths(code, season, before);
  return { code, season, teams: strengths?.teams ?? [] };
}

type StrengthContext = Awaited<ReturnType<typeof loadStrengths>>;
type Coefficient = 'attack' | 'defence';
const venues = [
  { venue: 'home', label: 'дома' },
  { venue: 'away', label: 'в гостях' },
] as const;
const coefficients = [
  { key: 'attack', label: 'Атака' },
  { key: 'defence', label: 'Оборона' },
] as const;
const numberFormat = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function StrengthCell({
  value,
  side,
  coefficient,
  range,
}: {
  value: number | null;
  side: 'a' | 'b';
  coefficient: Coefficient;
  range: number;
}) {
  const centered = (value ?? 1) - 1;
  const deviation = coefficient === 'attack' ? centered : -centered;
  const width = (Math.abs(deviation) / range) * 50;
  const extendsRight = side === 'a' ? deviation < 0 : deviation > 0;
  return (
    <td
      className={cn(
        'px-2 py-2 align-middle sm:px-4',
        side === 'a' ? 'text-right' : 'text-left',
      )}
    >
      <span className="font-semibold tabular-nums">
        {value === null ? '—' : numberFormat.format(value)}
      </span>
      {value !== null && (
        <div aria-hidden="true" className="relative mt-1 h-2 rounded-full bg-muted">
          <div
            className={cn(
              'absolute inset-y-0 rounded-full',
              side === 'a' ? 'bg-team-a' : 'bg-team-b',
            )}
            style={{
              left: `${extendsRight ? 50 : 50 - width}%`,
              width: `${width}%`,
            }}
          />
          <span className="absolute inset-y-0 left-1/2 w-px bg-foreground/70" />
        </div>
      )}
    </td>
  );
}

function SampleCell({
  strength,
  side,
}: {
  strength: RegularizedVenueStrength | null | undefined;
  side: 'a' | 'b';
}) {
  return (
    <td
      className={cn(
        'px-2 py-2 text-caption text-muted-foreground sm:px-4',
        side === 'a' ? 'text-right' : 'text-left',
      )}
    >
      {strength ? strength.matchCount : '—'}
      {strength?.lowData && (
        <span className="block text-status-live">Мало данных</span>
      )}
    </td>
  );
}

export async function CompareStrengths({
  teamA,
  teamB,
}: {
  teamA: CompareTeam;
  teamB: CompareTeam;
}) {
  await connection();
  let a: StrengthContext;
  let b: StrengthContext;
  try {
    const [codeA, codeB] = selectCompareStatCompetitions(
      teamA.competitions,
      teamB.competitions,
    );
    const before = new Date();
    const first = loadStrengths(codeA, before);
    [a, b] = await Promise.all([
      first,
      codeA === codeB ? first : loadStrengths(codeB, before),
    ]);
  } catch (error) {
    unstable_rethrow(error);
    console.error('compare strengths could not be loaded');
    return <ErrorState title="Не удалось загрузить показатели силы" />;
  }

  const left = a?.teams.find(({ teamId }) => teamId === teamA.id);
  const right = b?.teams.find(({ teamId }) => teamId === teamB.id);
  const range = Math.max(
    0.5,
    ...[left, right].flatMap((team) =>
      venues.flatMap(({ venue }) =>
        coefficients.map(({ key }) => Math.abs((team?.[venue]?.[key] ?? 1) - 1)),
      ),
    ),
  );

  return (
    <section
      aria-labelledby="compare-strengths-heading"
      className="min-w-0 overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className="space-y-1 p-4 sm:px-6">
        <h2 id="compare-strengths-heading" className="text-h2 font-semibold">
          Сила относительно лиги
        </h2>
        <p className="text-body-sm text-muted-foreground">
          Оценки по доступным матчам основного этапа за два сезона. Отметка 1,00 в
          центре шкалы — средний уровень турнира. Чем выше атака и ниже оборона, тем
          сильнее команда относительно своего турнира. На шкалах более сильные
          значения направлены к внешним краям.
        </p>
        <p className="text-caption text-muted-foreground">
          В прогнозе матча могут использоваться дополнительные поправки модели.
        </p>
        {!left?.home && !left?.away && !right?.home && !right?.away && (
          <p className="text-body-sm text-muted-foreground">
            Недостаточно данных для оценки силы
          </p>
        )}
        {a && b && (a.code !== b.code || a.season !== b.season) && (
          <p className="text-body-sm text-muted-foreground">
            Коэффициенты рассчитаны относительно разных турниров.
          </p>
        )}
      </div>
      <table className="w-full table-fixed text-body-sm tabular-nums">
        <caption className="sr-only">Сила атаки и обороны команд</caption>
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
        {venues.map(({ venue, label }) => (
          <tbody key={venue} className="border-t border-border">
            {coefficients.map(({ key, label: coefficientLabel }) => (
              <tr key={key} className="border-t border-border">
                <StrengthCell
                  value={left?.[venue]?.[key] ?? null}
                  side="a"
                  coefficient={key}
                  range={range}
                />
                <th
                  scope="row"
                  className="px-1 py-2 text-center text-caption font-medium
                    text-muted-foreground"
                >
                  {coefficientLabel} {label}
                </th>
                <StrengthCell
                  value={right?.[venue]?.[key] ?? null}
                  side="b"
                  coefficient={key}
                  range={range}
                />
              </tr>
            ))}
            <tr>
              <SampleCell strength={left?.[venue]} side="a" />
              <th
                scope="row"
                className="px-1 py-2 text-center text-caption font-normal
                  text-muted-foreground"
              >
                Матчи в выборке {label}
              </th>
              <SampleCell strength={right?.[venue]} side="b" />
            </tr>
          </tbody>
        ))}
      </table>
    </section>
  );
}
