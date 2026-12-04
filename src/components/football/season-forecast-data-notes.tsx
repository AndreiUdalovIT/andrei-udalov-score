import type { SiteCompetitionCode } from '@/lib/config/competitions';
import type { SeasonCalendarFixture } from '@/lib/model/season-calendar-sampler';

const formatCount = new Intl.NumberFormat('ru-RU');

export function SeasonForecastDataNotes({
  competitionCode,
  fixtures,
}: {
  competitionCode: SiteCompetitionCode;
  fixtures?: readonly SeasonCalendarFixture[];
}) {
  const championsLeague = competitionCode === 'CL';
  const fixedResults =
    fixtures?.filter(({ kind }) => kind === 'known-result').length ?? 0;

  return (
    <details className="rounded-md border border-border px-3 py-2 text-body-sm">
      <summary className="cursor-pointer font-medium">Данные и ограничения</summary>
      <div className="mt-2 space-y-3 text-muted-foreground">
        {fixtures ? (
          <dl className="grid gap-1">
            <div className="flex flex-wrap justify-between gap-x-3">
              <dt>
                {championsLeague
                  ? 'Результаты общего этапа в срезе'
                  : 'Результаты в срезе'}
              </dt>
              <dd className="tabular-nums">{formatCount.format(fixedResults)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-x-3">
              <dt>
                {championsLeague
                  ? 'Матчи общего этапа в симуляции'
                  : 'Матчи в симуляции'}
              </dt>
              <dd className="tabular-nums">
                {formatCount.format(fixtures.length - fixedResults)}
              </dd>
            </div>
          </dl>
        ) : (
          <p>
            Для расчёта нужны официальный снимок таблицы, полный календарь и оценки
            силы команд для оставшихся матчей.
          </p>
        )}
        <p>
          Сила атаки и обороны оценивается отдельно для домашних и выездных матчей.
          Чем меньше данных, тем больше вес начальной оценки. Обычно это средний
          уровень турнира. Отметка о нехватке данных относится к домашним или
          выездным оценкам, использованным для оставшихся матчей.
        </p>
        {competitionCode === 'PL' && (
          <p>
            Для новичков АПЛ начальной оценкой может служить история матчей в
            Чемпионшипе с поправкой на разницу между лигами.
          </p>
        )}
        {championsLeague ? (
          <p>
            Для Лиги чемпионов модель берёт историю основных этапов этого турнира.
            После жеребьёвки для расчёта нужны подтверждённые пары плей-офф.
          </p>
        ) : (
          <p>
            Когда клубу не хватает матчей в этой лиге и подходящей начальной оценки,
            прогноз на оставшийся матч может быть недоступен.
          </p>
        )}
      </div>
    </details>
  );
}
