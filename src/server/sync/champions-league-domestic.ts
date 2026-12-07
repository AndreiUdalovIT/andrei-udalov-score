import 'server-only';

import { championsLeagueDomesticStartSeason } from '@/lib/config/model-predictions';
import type { ClientOptions } from '@/lib/football-data/client';

import { syncCompetitionMatches } from './matches';
import { syncCompetitionTeams } from './teams';

type DomesticSyncOptions = {
  dates?: { dateFrom: string; dateTo: string };
  signal?: AbortSignal;
  requestCounter?: ClientOptions['requestCounter'];
};

export async function syncChampionsLeagueDomesticMatches(
  competitions: readonly { competitionCode: string; season: number }[],
  { dates, signal, requestCounter }: DomesticSyncOptions,
) {
  const league = competitions.find(
    ({ competitionCode }) => competitionCode === 'CL',
  );
  if (!league || league.season < championsLeagueDomesticStartSeason) return;

  const options = { season: league.season, signal, requestCounter };
  for (const code of ['PPL', 'DED']) {
    signal?.throwIfAborted();
    if (competitions.some(({ competitionCode }) => competitionCode === code))
      continue;

    const label = `${code} ${league.season}`;
    try {
      await syncCompetitionTeams(code, options);
      const { matchCount } = await syncCompetitionMatches(code, {
        ...options,
        ...dates,
      });
      console.log(
        `Synced ${label} for Champions League forecasts: ${matchCount} matches.`,
      );
    } catch {
      signal?.throwIfAborted();
      console.warn(
        `Could not update ${label} for Champions League forecasts. Using available results.`,
      );
    }
  }
}
