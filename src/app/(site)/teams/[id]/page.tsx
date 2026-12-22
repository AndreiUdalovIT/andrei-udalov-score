import { Scale } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, unstable_rethrow } from 'next/navigation';
import { cache, Suspense } from 'react';

import { compareHref } from '@/app/(site)/compare/compare-selection';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { FavoriteTeamButton } from '@/components/football/favorite-team-button';
import { TeamLogo } from '@/components/football/team-logo';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getTeam } from '@/server/queries/teams';

import { TeamMatches } from './team-matches';
import { TeamOverview } from './team-overview';
import { TeamSquad } from './team-squad';
import { TeamStats } from './team-stats';

const teamTabs = [
  { value: 'overview', label: 'Обзор' },
  { value: 'matches', label: 'Матчи' },
  { value: 'stats', label: 'Статистика' },
  { value: 'squad', label: 'Состав' },
] as const;

const loadTeamPage = cache(async (id: string) => {
  const teamId = Number(id);
  if (!/^[1-9]\d*$/.test(id) || teamId > 2_147_483_647) notFound();

  if (!process.env.DATABASE_URL) return { status: 'unconfigured' } as const;

  let team;
  try {
    team = await getTeam(teamId);
  } catch (error) {
    unstable_rethrow(error);
    console.error('team page could not be loaded');
    return { status: 'error' } as const;
  }
  if (!team) notFound();

  return { status: 'ready', team } as const;
});

export async function generateMetadata({
  params,
}: PageProps<'/teams/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const result = await loadTeamPage(id);
  return { title: result.status === 'ready' ? result.team.name : 'Команда' };
}

async function TeamContent({ params, searchParams }: PageProps<'/teams/[id]'>) {
  const { id } = await params;
  const result = await loadTeamPage(id);
  if (result.status === 'unconfigured') {
    return <EmptyState title="Данные команды недоступны" />;
  }
  if (result.status === 'error') {
    return (
      <ErrorState
        title="Не удалось загрузить команду"
        text="Попробуйте обновить страницу позже."
      />
    );
  }

  const { team } = result;

  const { tab, comp, view } = await searchParams;
  const activeTab = teamTabs.find(({ value }) => tab === value)?.value ?? 'overview';

  return (
    <div className="space-y-4">
      <header
        className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4
          sm:flex-row sm:items-center sm:gap-4 sm:p-6"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
          <TeamLogo src={team.crest} name={team.name} tla={team.tla} size={40} />
          <h1 className="min-w-0 flex-1 text-h1 font-semibold wrap-anywhere">
            {team.name}
          </h1>
          <FavoriteTeamButton teamId={team.id} teamName={team.shortName} />
        </div>
        <Button asChild variant="outline" size="lg" className="w-full sm:w-auto">
          <Link href={compareHref({ a: team.id, b: null })} prefetch={false}>
            <Scale aria-hidden="true" />
            Сравнить с…
          </Link>
        </Button>
      </header>
      <nav
        aria-label="Вкладки команды"
        className="flex flex-wrap gap-x-1 border-b border-border"
      >
        {teamTabs.map(({ value, label }) => (
          <Link
            key={value}
            href={`/teams/${team.id}?tab=${value}`}
            aria-current={activeTab === value ? 'page' : undefined}
            prefetch={false}
            scroll={false}
            className="inline-flex min-h-11 items-center border-b-2
              border-transparent px-2 text-body font-medium text-muted-foreground
              hover:text-foreground focus-visible:outline-2
              focus-visible:-outline-offset-2 focus-visible:outline-ring
              aria-[current=page]:border-primary aria-[current=page]:text-foreground"
          >
            {label}
          </Link>
        ))}
      </nav>
      <Suspense
        key={activeTab}
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка раздела"
            className="h-28 rounded-lg"
          />
        }
      >
        {activeTab === 'squad' ? (
          <TeamSquad teamId={team.id} />
        ) : activeTab === 'matches' ? (
          <TeamMatches teamId={team.id} competition={comp} view={view} />
        ) : activeTab === 'stats' ? (
          <TeamStats
            teamId={team.id}
            teamName={team.shortName || team.name}
            competition={comp}
          />
        ) : (
          <TeamOverview teamId={team.id} />
        )}
      </Suspense>
    </div>
  );
}

export default function TeamPage(props: PageProps<'/teams/[id]'>) {
  return (
    <div className="py-6">
      <Suspense
        fallback={
          <Skeleton
            role="status"
            aria-label="Загрузка команды"
            className="h-20 rounded-lg sm:h-24"
          />
        }
      >
        <TeamContent {...props} />
      </Suspense>
    </div>
  );
}
