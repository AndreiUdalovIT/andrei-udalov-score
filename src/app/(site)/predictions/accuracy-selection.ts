import {
  competitionConfig,
  findSiteCompetitionBySlug,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';
import type { SiteAccuracyPeriod } from '@/server/queries/accuracy-metrics';

type SearchValue = string | string[] | undefined;

export type AccuracySelection = {
  competition: SiteCompetitionCode | null;
  period: SiteAccuracyPeriod;
};

export function selectAccuracy({
  comp,
  period,
}: {
  comp?: SearchValue;
  period?: SearchValue;
}): AccuracySelection {
  return {
    competition:
      findSiteCompetitionBySlug(typeof comp === 'string' ? comp : undefined) ?? null,
    period: period === 'd7' || period === 'd30' ? period : 'season',
  };
}

export function accuracyHref({ competition, period }: AccuracySelection): string {
  const params = new URLSearchParams({ tab: 'accuracy' });
  if (competition) params.set('comp', competitionConfig[competition].slug);
  if (period !== 'season') params.set('period', period);
  return `/predictions?${params}`;
}
