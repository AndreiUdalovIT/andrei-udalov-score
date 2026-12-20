import {
  competitionConfig,
  findSiteCompetitionBySlug,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import type { Outcome } from '@/lib/types/football';

export type UpcomingSort = 'time' | 'conf' | 'even';

export type UpcomingSelection = {
  competition: SiteCompetitionCode | null;
  sort: UpcomingSort;
};

type SearchValue = string | string[] | undefined;

export function selectUpcoming({
  comp,
  sort,
}: {
  comp?: SearchValue;
  sort?: SearchValue;
}): UpcomingSelection {
  return {
    competition:
      findSiteCompetitionBySlug(typeof comp === 'string' ? comp : undefined) ?? null,
    sort: sort === 'conf' || sort === 'even' ? sort : 'time',
  };
}

export function upcomingHref({ competition, sort }: UpcomingSelection): string {
  const params = new URLSearchParams({ tab: 'upcoming' });
  if (competition) params.set('comp', competitionConfig[competition].slug);
  if (sort !== 'time') params.set('sort', sort);
  return `/predictions?${params}`;
}

type RankedFixture = {
  id: number;
  utcDate: Date;
  prediction: { percentages: Readonly<Record<Outcome, number>> } | null;
};

function priority(fixture: RankedFixture, sort: Exclude<UpcomingSort, 'time'>) {
  // Both rankings use the displayed percentages. Missing forecasts come last.
  if (!fixture.prediction) return 101;
  const [first = 0, second = 0] = Object.values(fixture.prediction.percentages).sort(
    (a, b) => b - a,
  );
  return sort === 'conf' ? -first : first - second;
}

/** Apply the selected ranking within one calendar day, breaking ties by kickoff and ID. */
export function sortUpcomingFixtures<T extends RankedFixture>(
  fixtures: readonly T[],
  sort: UpcomingSort,
): T[] {
  return fixtures.toSorted((a, b) => {
    const rank = sort === 'time' ? 0 : priority(a, sort) - priority(b, sort);
    return rank || a.utcDate.getTime() - b.utcDate.getTime() || a.id - b.id;
  });
}
