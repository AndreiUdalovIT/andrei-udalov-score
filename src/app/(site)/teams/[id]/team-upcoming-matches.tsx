import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';

import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { siteCompetitionCodes } from '@/lib/config/competitions';
import { getTeamMatchFeed } from '@/server/queries/matches';
import { getTeamCurrentCompetitions } from '@/server/queries/teams';

import { TeamFixtureList } from './team-fixture-list';

export async function TeamUpcomingMatches({ teamId }: { teamId: number }) {
  let matches;
  try {
    const current = await getTeamCurrentCompetitions(teamId);
    const seasons = siteCompetitionCodes.flatMap((code) => {
      const row = current.find((entry) => entry.code === code);
      return row ? [{ code, season: row.season }] : [];
    });
    matches = await getTeamMatchFeed(teamId, seasons, { upcomingLimit: 3 });
  } catch (error) {
    unstable_rethrow(error);
    console.error('team upcoming matches could not be loaded');
    return <ErrorState title="Не удалось загрузить ближайшие матчи" />;
  }

  return (
    <section aria-labelledby="team-upcoming-heading" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="team-upcoming-heading" className="text-h2 font-semibold">
          Ближайшие матчи
        </h2>
        <Button asChild size="lg" variant="link" className="px-0 text-body-sm">
          <Link href={`/teams/${teamId}?tab=matches`} prefetch={false}>
            Все матчи
          </Link>
        </Button>
      </div>
      {matches.length === 0 ? (
        <EmptyState title="В расписании пока нет предстоящих матчей" />
      ) : (
        <TeamFixtureList fixtures={matches} />
      )}
    </section>
  );
}
