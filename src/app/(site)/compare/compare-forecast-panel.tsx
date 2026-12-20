'use client';

import { useState } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { MethodologyLink } from '@/components/football/methodology-link';
import { PredictionBar } from '@/components/football/prediction-bar';
import { Button } from '@/components/ui/button';
import {
  competitionConfig,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import { cn } from '@/lib/utils';
import type { HypotheticalMatchForecasts } from '@/server/predictions/hypothetical';

import type { CompareTeam } from './compare-selection';

const goalFormat = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const percentFormat = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 1,
});

export function CompareForecastPanel({
  teamA,
  teamB,
  competition,
  forecasts,
}: {
  teamA: CompareTeam;
  teamB: CompareTeam;
  competition: SiteCompetitionCode | null;
  forecasts: HypotheticalMatchForecasts | null;
}) {
  const [homeTeamId, setHomeTeamId] = useState(teamA.id);
  const homeIsB = homeTeamId === teamB.id;
  const home = homeIsB ? teamB : teamA;
  const away = homeIsB ? teamA : teamB;
  const forecast = forecasts?.[home.id] ?? null;
  const homeColor = homeIsB ? 'bg-team-b' : 'bg-team-a';
  const awayColor = homeIsB ? 'bg-team-a' : 'bg-team-b';

  return (
    <section
      aria-labelledby="compare-forecast-heading"
      className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-4
        sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 id="compare-forecast-heading" className="text-h2 font-semibold">
            Если бы играли сейчас
          </h2>
          {competition && (
            <p className="text-body-sm text-muted-foreground">
              {competition === 'CL'
                ? 'Прогноз в контексте Лиги чемпионов'
                : `Турнир для прогноза — ${competitionConfig[competition].label}`}
            </p>
          )}
        </div>
        {forecasts && (
          <div
            role="group"
            aria-label="Кто играет дома"
            className="grid w-full max-w-full min-w-0 grid-cols-2 items-center gap-1
              rounded-lg bg-muted p-1 sm:flex sm:w-auto sm:flex-wrap"
          >
            <span className="col-span-2 px-2 text-caption text-muted-foreground">
              Дома
            </span>
            {[teamA, teamB].map((team) => (
              <Button
                key={team.id}
                type="button"
                variant={home.id === team.id ? 'secondary' : 'ghost'}
                aria-pressed={home.id === team.id}
                onClick={() => setHomeTeamId(team.id)}
                className="min-w-0 px-2 sm:flex-auto"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-2 shrink-0 rounded-sm',
                    team.id === teamA.id ? 'bg-team-a' : 'bg-team-b',
                  )}
                />
                <span className="min-w-0 truncate">{team.shortName}</span>
              </Button>
            ))}
          </div>
        )}
      </div>
      {!competition ? (
        <EmptyState
          variant="dashed"
          title="Нет общего турнира для прогноза"
          text="Для расчёта нужна общая национальная лига или участие обеих команд в Лиге чемпионов."
        />
      ) : forecast ? (
        <>
          <div
            className="grid gap-4
              lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.8fr)]"
          >
            <div className="min-w-0 space-y-2">
              <div
                className="grid grid-cols-3 gap-2 text-caption text-muted-foreground"
              >
                <span className="wrap-anywhere">П1 · {home.shortName}</span>
                <span className="text-center">Х · Ничья</span>
                <span className="text-right wrap-anywhere">
                  П2 · {away.shortName}
                </span>
              </div>
              <PredictionBar
                {...forecast.percentages}
                favorite={forecast.favorite}
                reverseColors={homeIsB}
              />
            </div>
            <dl className="min-w-0 space-y-2">
              <dt className="text-caption text-muted-foreground">
                Ожидаемые голы (λ)
              </dt>
              {[
                {
                  team: home,
                  venue: 'дома',
                  value: forecast.expectedGoals.home,
                  color: homeColor,
                },
                {
                  team: away,
                  venue: 'в гостях',
                  value: forecast.expectedGoals.away,
                  color: awayColor,
                },
              ].map(({ team, venue, value, color }) => (
                <dd
                  key={team.id}
                  className="flex min-w-0 items-center gap-2 text-body-sm"
                >
                  <span
                    aria-hidden="true"
                    className={cn('size-2 shrink-0 rounded-sm', color)}
                  />
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {team.shortName} · {venue}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {goalFormat.format(value)}
                  </span>
                </dd>
              ))}
            </dl>
            {forecast.topScore && (
              <div className="space-y-1 rounded-lg bg-muted p-3">
                <p className="text-caption text-muted-foreground">
                  Самый вероятный счёт
                </p>
                <p className="text-h1 font-semibold tabular-nums">
                  {forecast.topScore.homeGoals} : {forecast.topScore.awayGoals}
                </p>
                <p className="text-body-sm wrap-anywhere">
                  {home.shortName} — {away.shortName}
                </p>
                <p className="text-caption text-muted-foreground">
                  {percentFormat.format(forecast.topScore.probability)}
                </p>
              </div>
            )}
          </div>
          {forecast.expectedGoals.lowData && (
            <p className="text-caption text-muted-foreground">
              Мало данных по командам
            </p>
          )}
          <div
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
          >
            <p className="text-caption text-muted-foreground">
              Версия модели {forecast.modelVersion}
            </p>
            <MethodologyLink section="match" />
          </div>
        </>
      ) : (
        <EmptyState variant="dashed" title="Недостаточно данных для прогноза" />
      )}
    </section>
  );
}
