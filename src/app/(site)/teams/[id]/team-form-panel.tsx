'use client';

import { useState } from 'react';

import {
  SegmentedControl,
  type SegmentOption,
} from '@/components/common/segmented-control';
import { MatchFormList } from '@/components/football/match-form-list';
import type { StandingsVenue } from '@/lib/football/venue-stats';
import type { MatchFormHistory } from '@/server/queries/matches';

const venueOptions: readonly SegmentOption<StandingsVenue>[] = [
  { value: 'all', label: 'Все' },
  { value: 'home', label: 'Дома' },
  { value: 'away', label: 'В гостях' },
];

const sampleOptions = [
  { value: '5', label: '5 матчей' },
  { value: '10', label: '10 матчей' },
] as const;

export function TeamFormPanel({ history }: { history: MatchFormHistory }) {
  const [venue, setVenue] = useState<StandingsVenue>('all');
  const [sample, setSample] = useState<'5' | '10'>('5');
  const games = history[venue].slice(0, Number(sample));

  return (
    <section aria-labelledby="team-recent-form-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="team-recent-form-heading" className="text-h2 font-semibold">
          Форма команды
        </h2>
        <div className="flex min-w-0 flex-wrap gap-2">
          <SegmentedControl
            label="Место игры"
            options={venueOptions}
            value={venue}
            onChange={setVenue}
          />
          <SegmentedControl
            label="Количество матчей"
            options={sampleOptions}
            value={sample}
            onChange={setSample}
          />
        </div>
      </div>
      <p className="text-caption text-muted-foreground">
        Последние завершённые матчи турниров сайта. Счёт за 90 минут, голы команды
        указаны первыми.
      </p>
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <MatchFormList games={games} />
      </div>
    </section>
  );
}
