import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { StrengthBars } from '@/components/football/strength-bars';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  competitionConfig,
  siteCompetitionCodes,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import { getCompetitionStrengths } from '@/server/queries/strengths';
import { getTeamCurrentCompetitions } from '@/server/queries/teams';

import { TeamAccuracy } from './team-accuracy';
import { TeamStandingsTrend } from './team-standings-trend';
import { TeamVenueStats } from './team-venue-stats';

async function CurrentTeamStrengths({
  teamId,
  code,
  season,
}: {
  teamId: number;
  code: SiteCompetitionCode;
  season: number;
}) {
  await connection();
  let strengths;
  try {
    const data = await getCompetitionStrengths(code, season, new Date());
    strengths = data?.teams.find((team) => team.teamId === teamId);
  } catch (error) {
    unstable_rethrow(error);
    console.error('team strengths could not be loaded');
    return <ErrorState title="Не удалось загрузить показатели силы" />;
  }

  if (!strengths?.home && !strengths?.away) {
    return <EmptyState title="Недостаточно данных для оценки силы" />;
  }

  return <StrengthBars home={strengths.home} away={strengths.away} />;
}

export async function TeamStats({
  teamId,
  teamName,
  competition,
}: {
  teamId: number;
  teamName: string;
  competition: string | string[] | undefined;
}) {
  let current;
  try {
    current = await getTeamCurrentCompetitions(teamId);
  } catch (error) {
    unstable_rethrow(error);
    console.error('team competitions for statistics could not be loaded');
    return <ErrorState title="Не удалось загрузить турниры для статистики" />;
  }

  const options = siteCompetitionCodes.flatMap((code) => {
    const row = current.find((entry) => entry.code === code);
    return row ? [{ code, season: row.season, ...competitionConfig[code] }] : [];
  });
  const selected = options.find(({ slug }) => slug === competition) ?? options[0];

  return (
    <section aria-labelledby="team-stats-heading" className="min-w-0 space-y-3">
      <h2 id="team-stats-heading" className="text-h2 font-semibold">
        Статистика
      </h2>
      {options.length > 1 && (
        <nav aria-label="Турнир для статистики" className="flex flex-wrap gap-2">
          {options.map(({ slug, label }) => (
            <Button
              key={slug}
              asChild
              size="lg"
              variant={selected?.slug === slug ? 'secondary' : 'outline'}
              className="px-3"
            >
              <Link
                href={`/teams/${teamId}?tab=stats&comp=${slug}`}
                prefetch={false}
                scroll={false}
                aria-current={selected?.slug === slug ? 'page' : undefined}
              >
                {label}
              </Link>
            </Button>
          ))}
        </nav>
      )}
      {selected ? (
        <>
          <p className="text-body-sm text-muted-foreground">
            {selected.label} · Сезон {selected.season}/
            {String(selected.season + 1).slice(-2)}
          </p>
          <section aria-labelledby="team-strength-heading" className="space-y-3">
            <h3 id="team-strength-heading" className="text-h3">
              Сила атаки и обороны
            </h3>
            <Suspense
              key={`${selected.code}:${selected.season}`}
              fallback={
                <Skeleton
                  role="status"
                  aria-label="Загрузка показателей силы"
                  className="h-28 rounded-lg"
                />
              }
            >
              <CurrentTeamStrengths
                teamId={teamId}
                code={selected.code}
                season={selected.season}
              />
            </Suspense>
          </section>
          <section aria-labelledby="team-venue-heading" className="space-y-3">
            <h3 id="team-venue-heading" className="text-h3">
              Дома и в гостях
            </h3>
            <Suspense
              key={`${selected.code}:${selected.season}`}
              fallback={
                <Skeleton
                  role="status"
                  aria-label="Загрузка результатов дома и в гостях"
                  className="h-28 rounded-lg"
                />
              }
            >
              <TeamVenueStats
                teamId={teamId}
                code={selected.code}
                season={selected.season}
              />
            </Suspense>
          </section>
          <section aria-labelledby="team-accuracy-heading" className="space-y-3">
            <h3 id="team-accuracy-heading" className="text-h3">
              Точность модели
            </h3>
            <Suspense
              key={`${selected.code}:${selected.season}`}
              fallback={
                <Skeleton
                  role="status"
                  aria-label="Загрузка точности прогнозов команды"
                  className="h-28 rounded-lg"
                />
              }
            >
              <TeamAccuracy
                teamId={teamId}
                code={selected.code}
                season={selected.season}
              />
            </Suspense>
          </section>
          <section aria-labelledby="team-trend-heading" className="space-y-3">
            <h3 id="team-trend-heading" className="text-h3">
              Место и очки по турам
            </h3>
            <Suspense
              key={`${selected.code}:${selected.season}`}
              fallback={
                <Skeleton
                  role="status"
                  aria-label="Загрузка истории таблицы"
                  className="h-28 rounded-lg"
                />
              }
            >
              <TeamStandingsTrend
                teamId={teamId}
                teamName={teamName}
                code={selected.code}
                season={selected.season}
              />
            </Suspense>
          </section>
        </>
      ) : (
        <EmptyState title="Пока нет данных о турнирах команды" />
      )}
    </section>
  );
}
