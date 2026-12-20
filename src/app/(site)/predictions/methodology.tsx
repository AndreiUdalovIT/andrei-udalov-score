import { ChevronRight } from 'lucide-react';
import Link from 'next/link';

import { competitionConfig } from '@/lib/config/competitions';
import {
  championsLeagueClubModelVersion,
  championsLeagueDomesticModelVersion,
  domesticLeagueClubCompetitionCodes,
  domesticLeagueClubModelVersion,
  predictionModelConfig,
} from '@/lib/config/model-predictions';
import { strengthModelOptions } from '@/lib/config/model-strengths';
import { siteLinks } from '@/lib/config/site';

import { MethodologyExample } from './methodology-example';
import { MethodologyScroll } from './methodology-scroll';

const contents = [
  { id: 'model-pipeline', label: 'Как устроена модель' },
  { id: 'model-season', label: 'Симуляция сезона' },
  { id: 'model-newcomers', label: 'Начало сезона и новички' },
  { id: 'model-limits', label: 'Ограничения' },
  { id: 'model-accuracy', label: 'Как оцениваем точность' },
  { id: 'model-versions', label: 'Версии модели' },
  { id: 'model-glossary', label: 'Словарь' },
] as const;
const domesticLeagues = domesticLeagueClubCompetitionCodes
  .map((code) => competitionConfig[code].label)
  .join(', ');
const sectionClass = 'scroll-mt-20 space-y-3';
const headingClass = 'text-h2 font-semibold';
const paragraphClass = 'text-body leading-relaxed text-muted-foreground';
const linkClass =
  'inline-flex min-h-9 items-center gap-1 text-body-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring';

const versions = [
  {
    version: predictionModelConfig.version,
    description:
      'Базовые коэффициенты атаки и обороны отдельно для домашних и выездных матчей. Основная версия Бундеслиги. Используется также для базовых прогнозов остальных лиг и ЛЧ, когда расширенные оценки недоступны.',
  },
  {
    version: domesticLeagueClubModelVersion,
    description: `${domesticLeagues}. Совместная оценка атаки и обороны с учётом силы соперников по текущему и предыдущему сезонам. Применяется при достаточной истории обеих команд.`,
  },
  {
    version: championsLeagueDomesticModelVersion,
    description:
      'Уточнение интенсивностей голов в ЛЧ по доступным результатам команд в национальных лигах и различиям их силы.',
  },
  {
    version: championsLeagueClubModelVersion,
    description:
      'Совместная оценка силы клубов по матчам ЛЧ и семи национальных лиг с повышенным весом европейских матчей и недавней формы. Доступны данные пяти лиг сайта, Португалии и Нидерландов. Применяется на общем этапе ЛЧ при достаточной истории.',
  },
];

const glossary = [
  { term: 'λ (лямбда)', definition: 'Ожидаемое число голов команды за 90 минут.' },
  {
    term: 'П1 / Х / П2',
    definition: 'Победа хозяев, ничья, победа гостей за основное время.',
  },
  {
    term: 'Сила атаки и обороны',
    definition:
      'Относительные коэффициенты результативности и пропускаемых голов. Значение обороны ниже 1 соответствует более сильной защите.',
  },
  {
    term: 'Калибровка',
    definition:
      'Соответствие прогнозируемых вероятностей частоте наступления исходов.',
  },
  {
    term: 'Brier score',
    definition:
      'Средняя сумма квадратов ошибок вероятностей исходов. Диапазон от 0 до 2.',
  },
  {
    term: 'Время среза',
    definition: 'Граница доступности данных, по которым рассчитан прогноз.',
  },
  {
    term: 'Симуляция Монте-Карло',
    definition:
      'Многократное моделирование возможных результатов оставшихся матчей.',
  },
];

export function Methodology() {
  const { halfLifeDays, priorMatchCount } = strengthModelOptions.PL;
  return (
    <div
      className="grid min-w-0 items-start gap-6 lg:grid-cols-[12rem_minmax(0,1fr)]
        lg:gap-8"
    >
      <nav
        aria-label="Содержание методологии"
        className="flex min-w-0 flex-wrap gap-1.5 lg:sticky lg:top-20 lg:flex-col
          lg:gap-1"
      >
        {contents.map(({ id, label }) => (
          <a
            key={id}
            href={`#${id}`}
            className="rounded-md px-2.5 py-2 text-body-sm text-muted-foreground
              hover:bg-muted hover:text-foreground focus-visible:outline-2
              focus-visible:outline-ring"
          >
            {label}
          </a>
        ))}
      </nav>
      <article className="max-w-3xl min-w-0 space-y-9">
        <MethodologyScroll />
        <section
          id="model-pipeline"
          aria-labelledby="model-pipeline-title"
          className={sectionClass}
        >
          <h3 id="model-pipeline-title" className={headingClass}>
            Как устроена модель
          </h3>
          <p className={paragraphClass}>
            Модель оценивает силу команд по результатам матчей, переводит её в
            ожидаемые голы и рассчитывает вероятности всех возможных счетов за
            основное время.
          </p>
          <ol
            className="ml-5 list-decimal space-y-4 marker:font-semibold
              marker:text-primary"
          >
            <li className="space-y-1 pl-1">
              <h4 className="font-semibold">Данные о матчах</h4>
              <p className={paragraphClass}>
                Расписание, результаты и таблицы поступают из{' '}
                <a
                  href={siteLinks.dataSource}
                  className="font-medium text-primary hover:underline"
                >
                  football-data.org
                </a>{' '}
                при синхронизации. Для оценки силы используются завершённые матчи
                текущего и предыдущего сезонов с доступным до времени среза счётом за
                90 минут.
              </p>
            </li>
            <li className="space-y-1 pl-1">
              <h4 className="font-semibold">Оценка силы</h4>
              <p className={paragraphClass}>
                В базовой версии голы команды сравниваются со средней
                результативностью турнира отдельно дома и в гостях. Вес матча
                уменьшается вдвое за {halfLifeDays} дней. Сглаживание с весом{' '}
                {priorMatchCount} условных матчей уменьшает влияние небольшой
                выборки. Версии с совместной оценкой клубов дополнительно учитывают
                силу соперников.
              </p>
            </li>
            <li className="space-y-1 pl-1">
              <h4 className="font-semibold">Ожидаемые голы</h4>
              <p className={paragraphClass}>
                Базовая формула перемножает среднюю результативность хозяев или
                гостей в турнире, коэффициент атаки команды и коэффициент обороны
                соперника. Версии с совместной оценкой клубов получают интенсивности
                из подобранных параметров атаки, обороны и поля.
              </p>
              <div className="space-y-1 rounded-md bg-muted px-3 py-2 text-body-sm">
                <p>λ хозяев = средние голы хозяев × атака хозяев × оборона гостей</p>
                <p>λ гостей = средние голы гостей × атака гостей × оборона хозяев</p>
              </div>
            </li>
            <li className="space-y-1 pl-1">
              <h4 className="font-semibold">Распределение Пуассона</h4>
              <p className={paragraphClass}>
                Для ожидаемого числа голов λ вероятность забить ровно k голов
                определяется формулой распределения Пуассона.
              </p>
              <p
                className="rounded-md bg-muted px-3 py-2 font-mono text-body-sm
                  tabular-nums"
              >
                P(G = k) = e<sup>−λ</sup> × λ<sup>k</sup> / k!
              </p>
              <p className={paragraphClass}>
                При предположении независимости числа голов двух команд вероятность
                точного счёта равна произведению двух вероятностей. Сумма
                вероятностей всех счетов, где хозяева забили больше, даёт П1.
                Аналогично рассчитываются Х и П2.
              </p>
            </li>
            <li className="space-y-1 pl-1">
              <h4 className="font-semibold">Публикация прогноза</h4>
              <p className={paragraphClass}>
                После синхронизации модель рассчитывает ближайшие матчи с доступными
                данными и сохраняет вероятности, участников, время начала, срез и
                версию модели. До матча прогноз может обновляться вместе с данными, а
                для завершённого матча используется сохранённый предматчевый прогноз.
              </p>
            </li>
          </ol>
          <MethodologyExample />
        </section>

        <section
          id="model-season"
          aria-labelledby="model-season-title"
          className={sectionClass}
        >
          <h3 id="model-season-title" className={headingClass}>
            Симуляция сезона
          </h3>
          <p className={paragraphClass}>
            Модель фиксирует сыгранные матчи, официальную таблицу и известные
            корректировки очков. Для оставшихся матчей разыгрываются возможные счета
            с интенсивностями голов на момент среза.
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              ['10 000', 'прогонов по умолчанию'],
              ['80 %', 'центральный диапазон итоговых очков'],
              ['6', 'поддерживаемых турниров'],
            ].map(([value, label]) => (
              <div
                key={label}
                className="min-w-0 space-y-1 rounded-lg border border-border bg-card
                  p-3"
              >
                <strong className="text-h2 font-semibold tabular-nums">
                  {value}
                </strong>
                <p className="text-caption text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>
          <p className={paragraphClass}>
            Доля прогонов, в которых команда занимает определённое место, становится
            его вероятностью. Учитываются правила равенства очков и настроенные зоны
            турниров. При неопределённом решающем критерии модель может показывать
            диапазоны вероятностей.
          </p>
          <p className={paragraphClass}>
            В ЛЧ моделируются общий этап, жеребьёвки и пары плей-офф с учётом
            подтверждённых результатов и сетки. Для дополнительного времени
            интенсивность голов составляет треть от основной, а серия пенальти
            моделируется с равными шансами команд.
          </p>
          <Link href="/predictions?tab=season" className={linkClass}>
            Открыть прогноз сезона{' '}
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </section>

        <section
          id="model-newcomers"
          aria-labelledby="model-newcomers-title"
          className={sectionClass}
        >
          <h3 id="model-newcomers-title" className={headingClass}>
            Начало сезона и новички
          </h3>
          <div className="grid gap-2">
            {[
              [
                'Мало сыгранных матчей',
                'Доступные результаты предыдущего сезона входят в выборку вместе с текущими. Сглаживание снижает чувствительность оценок к случайным результатам.',
              ],
              [
                'Команды, вышедшие в АПЛ',
                'При наличии достаточной истории используются показатели Чемпионшипа, скорректированные по историческим переходам других клубов в АПЛ.',
              ],
              [
                'Недостаточная история',
                'Новичкам других лиг требуется собственная история в турнире. В ЛЧ помогают доступные данные национальных лиг. При ограниченной выборке возможен прогноз с пометкой «Мало данных по командам» или отсутствие прогноза.',
              ],
            ].map(([title, description]) => (
              <div
                key={title}
                className="space-y-1 rounded-lg border border-border bg-card p-3
                  sm:p-4"
              >
                <h4 className="font-semibold">{title}</h4>
                <p className={paragraphClass}>{description}</p>
              </div>
            ))}
          </div>
        </section>

        <section
          id="model-limits"
          aria-labelledby="model-limits-title"
          className={sectionClass}
        >
          <h3 id="model-limits-title" className={headingClass}>
            Ограничения
          </h3>
          <ul
            className="ml-5 list-disc space-y-2 text-body leading-relaxed
              text-muted-foreground"
          >
            <li>
              Расчёт опирается на результаты матчей. Данные об ударах и их качестве
              (xG), травмах, составах перед игрой, погоде и коэффициентах букмекеров
              отсутствуют в признаках модели.
            </li>
            <li>
              Пуассоновское распределение предполагает независимость голов команд. В
              реальной игре счёт, удаления и тактика влияют на дальнейшую
              результативность.
            </li>
            <li>
              Сила команды может измениться быстрее, чем это отражено в исторических
              результатах. Особенно заметно это после трансферов, смены тренера и в
              начале сезона.
            </li>
            <li>
              Полнота прогнозов зависит от доступной истории, календаря и
              актуальности синхронизации. Сезонная симуляция дополнительно зависит от
              подтверждённых правил турнира и известных решающих критериев.
            </li>
          </ul>
        </section>

        <section
          id="model-accuracy"
          aria-labelledby="model-accuracy-title"
          className={sectionClass}
        >
          <h3 id="model-accuracy-title" className={headingClass}>
            Как оцениваем точность
          </h3>
          <p className={paragraphClass}>
            Оценка использует последний доступный публичный прогноз, опубликованный
            до матча на тех же участников и время начала, и сохранённый результат за
            90 минут. Точность исходов — доля совпадений наиболее вероятного исхода с
            фактом. В отчёте учитываются все публичные версии модели, а рядом с долей
            показан 95%-й интервал Уилсона.
          </p>
          <p className={paragraphClass}>
            Brier score — средняя сумма квадратов разностей между вероятностями и
            фактическими исходами. Фактическому исходу соответствует 1, остальным 0.
            Меньшее значение соответствует более точному вероятностному прогнозу.
          </p>
          <div
            className="space-y-2 rounded-lg border border-border bg-card p-3 sm:p-4"
          >
            <p className="text-caption text-muted-foreground">
              Пример. П1 — 60 %, Х — 25 %, П2 — 15 %.
            </p>
            <p className="text-body-sm tabular-nums">
              Победа хозяев — (1 − 0,60)² + 0,25² + 0,15² = <strong>0,245</strong>
            </p>
            <p className="text-body-sm tabular-nums">
              Победа гостей — 0,60² + 0,25² + (1 − 0,15)² = <strong>1,145</strong>
            </p>
          </div>
          <p className={paragraphClass}>
            При равных шансах Brier score равен 0,667. Стратегия «Всегда П1»
            угадывает фактическую долю побед хозяев. Калибровка сравнивает среднюю
            вероятность исхода с его реальной частотой в диапазонах по 10 процентных
            пунктов. Также оцениваются попадания счёта в три наиболее вероятных
            варианта и неожиданные исходы с вероятностью ниже 20 %.
          </p>
          <Link href="/predictions?tab=accuracy" className={linkClass}>
            Открыть точность модели{' '}
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </section>

        <section
          id="model-versions"
          aria-labelledby="model-versions-title"
          className={sectionClass}
        >
          <h3 id="model-versions-title" className={headingClass}>
            Версии модели
          </h3>
          <p className={paragraphClass}>
            Версия зависит от турнира и доступности данных. Она сохраняется с каждым
            прогнозом и отображается в деталях матча.
          </p>
          <dl
            className="divide-y divide-border rounded-lg border border-border
              bg-card"
          >
            {versions.map(({ version, description }) => (
              <div key={version} className="space-y-1 p-3 sm:p-4">
                <dt className="font-mono text-body-sm font-semibold wrap-break-word">
                  {version}
                </dt>
                <dd className={paragraphClass}>{description}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section
          id="model-glossary"
          aria-labelledby="model-glossary-title"
          className={sectionClass}
        >
          <h3 id="model-glossary-title" className={headingClass}>
            Словарь
          </h3>
          <dl className="divide-y divide-border border-y border-border">
            {glossary.map(({ term, definition }) => (
              <div
                key={term}
                className="grid gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]
                  sm:gap-4"
              >
                <dt className="font-semibold">{term}</dt>
                <dd className={paragraphClass}>{definition}</dd>
              </div>
            ))}
          </dl>
        </section>
      </article>
    </div>
  );
}
