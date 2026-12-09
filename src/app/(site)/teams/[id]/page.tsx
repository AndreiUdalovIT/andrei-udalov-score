import type { Metadata } from 'next';
import { notFound, unstable_rethrow } from 'next/navigation';
import { cache, Suspense } from 'react';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { TeamLogo } from '@/components/football/team-logo';
import { Skeleton } from '@/components/ui/skeleton';
import { getTeam } from '@/server/queries/teams';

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

async function TeamContent({ params }: PageProps<'/teams/[id]'>) {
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

  return (
    <header
      className="flex items-center gap-3 rounded-lg border border-border bg-card p-4
        sm:gap-4 sm:p-6"
    >
      <TeamLogo src={team.crest} name={team.name} tla={team.tla} size={40} />
      <h1 className="min-w-0 text-h1 font-semibold wrap-anywhere">{team.name}</h1>
    </header>
  );
}

export default function TeamPage(props: PageProps<'/teams/[id]'>) {
  return (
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
  );
}
