'use client';

import { useRouter } from 'next/navigation';

import {
  SegmentedControl,
  type SegmentOption,
} from '@/components/common/segmented-control';
import type { StandingsVenue } from '@/lib/football/venue-stats';

const options: readonly SegmentOption<StandingsVenue>[] = [
  { value: 'all', label: 'Все' },
  { value: 'home', label: 'Дома' },
  { value: 'away', label: 'В гостях' },
];

export function StandingsVenueControl({
  slug,
  venue,
}: {
  slug: string;
  venue: StandingsVenue;
}) {
  const router = useRouter();

  return (
    <SegmentedControl
      label="Матчи в таблице"
      options={options}
      value={venue}
      onChange={(next) => {
        const table = `/leagues/${slug}?tab=table`;
        router.push(next === 'all' ? table : `${table}&venue=${next}`, {
          scroll: false,
        });
      }}
    />
  );
}
