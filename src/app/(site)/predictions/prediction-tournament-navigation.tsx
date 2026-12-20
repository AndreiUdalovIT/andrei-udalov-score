import Link from 'next/link';

import { Button } from '@/components/ui/button';
import {
  competitionConfig,
  siteCompetitionCodes,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';

const tournaments = siteCompetitionCodes.map((code) => ({
  value: code,
  label: competitionConfig[code].label,
}));

export function PredictionTournamentNavigation({
  label,
  competition,
  includeAll = false,
  hrefFor,
}: {
  label: string;
  competition: SiteCompetitionCode | null;
  includeAll?: boolean;
  hrefFor: (competition: SiteCompetitionCode | null) => string;
}) {
  const options = includeAll
    ? [{ value: null, label: 'Все турниры' }, ...tournaments]
    : tournaments;

  return (
    <nav aria-label={label} className="flex min-w-0 flex-wrap gap-2">
      {options.map(({ value, label }) => {
        const active = competition === value;
        return (
          <Button
            key={value ?? 'all'}
            asChild
            size="lg"
            variant={active ? 'default' : 'outline'}
            className="rounded-full px-3 text-body-sm"
          >
            <Link
              href={hrefFor(value)}
              aria-current={active ? 'page' : undefined}
              prefetch={false}
              scroll={false}
            >
              {label}
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}
