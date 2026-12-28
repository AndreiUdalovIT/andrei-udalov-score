import type { Metadata } from 'next';
import { unstable_rethrow } from 'next/navigation';
import { Suspense } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { siteCompetitionCodes } from '@/lib/config/competitions';
import { socialImageSize } from '@/lib/social-image';
import { getCompetitionSeasons } from '@/server/queries/competitions';
import { getCompetitionTeams, getTeam } from '@/server/queries/teams';

import { CompareAccuracy } from './compare-accuracy';
import { CompareCharts } from './compare-charts';
import { CompareControls } from './compare-controls';
import { CompareForecast } from './compare-forecast';
import { CompareHeadToHead } from './compare-head-to-head';
import { CompareSeasonStats } from './compare-season-stats';
import {
  parseCompareTeamId,
  selectCompareTeams,
  type CompareTeam,
} from './compare-selection';
import { getCompareShareData } from './compare-share-data';
import { CompareStrengths } from './compare-strengths';

export async function generateMetadata({
  searchParams,
}: PageProps<'/compare'>): Promise<Metadata> {
  const result = await getCompareShareData(await searchParams);
  const description =
    'Сравните статистику, форму и очные встречи футбольных клубов.';
  if (result.status !== 'ready') {
    return {
      title: 'Сравнение',
      description,
      alternates: { canonical: '/compare' },
    };
  }

  const { canonical, teams } = result;
  const title = `${teams[0].name} — ${teams[1].name}`;
  const imagePath = canonical.replace('/compare?', '/compare/share-image?');
  const previewHost =
    process.env.VERCEL_ENV === 'preview'
      ? process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL
      : undefined;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: 'website',
      siteName: 'Udalov Score',
      locale: 'ru_RU',
      url: canonical,
      title,
      description,
      images: {
        url: previewHost ? new URL(imagePath, `https://${previewHost}`) : imagePath,
        alt: title,
        type: 'image/png',
        ...socialImageSize,
      },
    },
  };
}

async function loadCompareTeams(
  query: Awaited<PageProps<'/compare'>['searchParams']>,
) {
  const competitions = await Promise.all(
    siteCompetitionCodes.map(async (code) => {
      const [season] = await getCompetitionSeasons(code);
      const teams =
        season === undefined ? [] : await getCompetitionTeams(code, season);
      return { code, teams };
    }),
  );

  const clubs = new Map<number, CompareTeam>();
  for (const { code, teams } of competitions) {
    for (const { id, name, shortName, tla, crest } of teams) {
      const club = clubs.get(id);
      if (club) {
        club.competitions.push(code);
      } else {
        clubs.set(id, { id, name, shortName, tla, crest, competitions: [code] });
      }
    }
  }

  // A known club opened from its profile may be outside the current rosters.
  const requestedIds = new Set(
    [query.a, query.b]
      .map(parseCompareTeamId)
      .filter((id): id is number => id !== null && !clubs.has(id)),
  );

  for (const team of await Promise.all([...requestedIds].map(getTeam))) {
    if (team) {
      const { id, name, shortName, tla, crest } = team;
      clubs.set(id, { id, name, shortName, tla, crest, competitions: [] });
    }
  }

  return [...clubs.values()].sort(
    (left, right) =>
      left.shortName.localeCompare(right.shortName) || left.id - right.id,
  );
}

async function CompareContent({
  searchParams,
}: Pick<PageProps<'/compare'>, 'searchParams'>) {
  const query = await searchParams;
  if (!process.env.DATABASE_URL) {
    return <ErrorState title="Данные команд недоступны" />;
  }

  let teams;
  try {
    teams = await loadCompareTeams(query);
  } catch (error) {
    unstable_rethrow(error);
    console.error('compare teams could not be loaded');
    return <ErrorState title="Не удалось загрузить команды" />;
  }

  if (teams.length === 0) return <EmptyState title="Команды пока недоступны" />;

  const selection = selectCompareTeams(query, teams);
  const teamA = teams.find(({ id }) => id === selection.a);
  const teamB = teams.find(({ id }) => id === selection.b);

  return (
    <>
      <CompareControls teams={teams} selection={selection} />
      {teamA && teamB ? (
        <>
          <Suspense
            key={[teamA.id, teamB.id].sort((a, b) => a - b).join(':')}
            fallback={
              <Skeleton
                role="status"
                aria-label="Расчёт прогноза"
                className="h-48 rounded-lg"
              />
            }
          >
            <CompareForecast teamA={teamA} teamB={teamB} />
          </Suspense>
          <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
            <Suspense
              fallback={
                <Skeleton
                  role="status"
                  aria-label="Загрузка показателей сезона"
                  className="h-72 rounded-lg"
                />
              }
            >
              <CompareSeasonStats teamA={teamA} teamB={teamB} />
            </Suspense>
            <div className="min-w-0 space-y-4">
              <Suspense
                fallback={
                  <Skeleton
                    role="status"
                    aria-label="Загрузка показателей силы"
                    className="h-72 rounded-lg"
                  />
                }
              >
                <CompareStrengths teamA={teamA} teamB={teamB} />
              </Suspense>
              <Suspense
                fallback={
                  <Skeleton
                    role="status"
                    aria-label="Загрузка точности прогнозов"
                    className="h-48 rounded-lg"
                  />
                }
              >
                <CompareAccuracy teamA={teamA} teamB={teamB} />
              </Suspense>
            </div>
          </div>
          <Suspense
            key={`charts:${[teamA.id, teamB.id].sort((a, b) => a - b).join(':')}`}
            fallback={
              <Skeleton
                role="status"
                aria-label="Загрузка сравнительных графиков"
                className="h-72 rounded-lg"
              />
            }
          >
            <CompareCharts teamA={teamA} teamB={teamB} />
          </Suspense>
          <Suspense
            fallback={
              <Skeleton
                role="status"
                aria-label="Загрузка личных встреч"
                className="h-72 rounded-lg"
              />
            }
          >
            <CompareHeadToHead teamA={teamA} teamB={teamB} />
          </Suspense>
        </>
      ) : (
        <EmptyState title="Выберите две команды для сравнения" />
      )}
    </>
  );
}

export default function ComparePage({ searchParams }: PageProps<'/compare'>) {
  return (
    <div className="flex flex-col gap-4 py-6">
      <h1 className="text-h1">Сравнение команд</h1>
      <Suspense
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка команд"
            className="h-28 rounded-lg"
          />
        }
      >
        <CompareContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
