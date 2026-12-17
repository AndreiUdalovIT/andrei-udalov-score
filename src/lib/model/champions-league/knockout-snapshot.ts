import {
  sampleFirstChampionsLeagueForecastRun,
  type ChampionsLeagueForecastInput,
  type ChampionsLeagueForecastResult,
} from './forecast';
import {
  CHAMPIONS_LEAGUE_SIMULATION_ALGORITHM,
  createChampionsLeagueSimulation,
} from './simulation';
import { SEEDED_RANDOM_ALGORITHM } from '../seeded-random';

import {
  createChampionsLeagueKnockoutForecasts,
  type ChampionsLeagueKnockoutStrengths,
} from './knockout-forecasts';
import { createChampionsLeagueKnockoutMatchProviders } from './match-providers';
import type { ChampionsLeagueKnockoutObservation } from './knockout-observation';

const knockoutSnapshotVersion = 'ucl-observed-poisson-knockout-v1';

type StoredObservation = Omit<
  ChampionsLeagueKnockoutObservation,
  'utcDate' | 'observedAt'
> & {
  readonly kickoffMs: number;
  readonly observedAtMs: number;
};

type ChampionsLeagueKnockoutSnapshot = {
  readonly version: typeof knockoutSnapshotVersion;
  readonly strengths: ChampionsLeagueKnockoutStrengths;
  readonly observations: readonly StoredObservation[];
};

export type ReplayableChampionsLeagueInput = Omit<
  ChampionsLeagueForecastInput,
  'matches'
> & {
  readonly knockoutSnapshot: ChampionsLeagueKnockoutSnapshot;
};

export type StoredChampionsLeagueForecast = ChampionsLeagueForecastResult & {
  /** Older results may have been calculated with caller-supplied providers. */
  readonly knockoutSnapshot?: ChampionsLeagueKnockoutSnapshot;
};

export function snapshotChampionsLeagueKnockout(
  strengths: ChampionsLeagueKnockoutStrengths,
  observations: readonly ChampionsLeagueKnockoutObservation[],
): ChampionsLeagueKnockoutSnapshot {
  return {
    version: knockoutSnapshotVersion,
    strengths,
    observations: observations.map(({ utcDate, observedAt, ...match }) => ({
      ...match,
      kickoffMs: utcDate.getTime(),
      observedAtMs: observedAt.getTime(),
    })),
  };
}

/** Rebuild match providers from the same JSON data stored with a forecast. */
export function restoreChampionsLeagueForecastInput({
  knockoutSnapshot,
  ...input
}: ReplayableChampionsLeagueInput): ChampionsLeagueForecastInput {
  if (knockoutSnapshot.version !== knockoutSnapshotVersion)
    throw new RangeError('unsupported Champions League knockout snapshot version');

  const observations = knockoutSnapshot.observations.map(
    ({ kickoffMs, observedAtMs, ...match }) => ({
      ...match,
      utcDate: new Date(kickoffMs),
      observedAt: new Date(observedAtMs),
    }),
  );
  return {
    ...input,
    matches: createChampionsLeagueKnockoutMatchProviders({
      season: input.season,
      dataCutoffMs: input.dataCutoffMs,
      observations,
      forecasts: createChampionsLeagueKnockoutForecasts(knockoutSnapshot.strengths),
    }),
  };
}

/** Replay one outcome only when the published inputs and engine versions match. */
export function replayPublishedChampionsLeagueScenario(
  forecast: StoredChampionsLeagueForecast,
) {
  const { knockoutSnapshot, inputSnapshot, versions } = forecast;
  if (
    knockoutSnapshot?.version !== knockoutSnapshotVersion ||
    versions?.simulation !== CHAMPIONS_LEAGUE_SIMULATION_ALGORITHM ||
    versions.random !== SEEDED_RANDOM_ALGORITHM
  ) {
    return null;
  }

  const input = restoreChampionsLeagueForecastInput({
    ...inputSnapshot,
    knockoutSnapshot,
  });
  const sample = forecast.scenarioSeed
    ? createChampionsLeagueSimulation(input).sample(forecast.scenarioSeed)
    : sampleFirstChampionsLeagueForecastRun(input);
  return sample.status === 'complete' ? sample : null;
}
