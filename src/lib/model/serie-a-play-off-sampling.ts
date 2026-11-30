import {
  createKnockoutSampler,
  type KnockoutLegInput,
  type KnockoutSampler,
} from './knockout-sampler';
import type { PoissonDistributionOptions } from './poisson-distribution';

type PlayOffGoalRates = Readonly<{ homeRate90: number; awayRate90: number }>;

export type SerieAPlayOffScenario = {
  readonly higherTeamId: number;
  readonly lowerTeamId: number;
  readonly higherHome: PlayOffGoalRates;
  /** Chance that the higher mini-table seed wins the shootout, if needed. */
  readonly higherSeedShootoutWinProbability: number;
} & (
  | { readonly kind: 'title' }
  | { readonly kind: 'survival'; readonly lowerHome: PlayOffGoalRates }
);

export function copySerieAPlayOffScenarios(
  scenarios: readonly SerieAPlayOffScenario[],
): SerieAPlayOffScenario[] {
  function copyRates(rates: PlayOffGoalRates): PlayOffGoalRates {
    if (rates == null) throw new RangeError('play-off goal rates are required');
    return { homeRate90: rates.homeRate90, awayRate90: rates.awayRate90 };
  }

  return Array.from(scenarios, (scenario): SerieAPlayOffScenario => {
    if (scenario == null)
      throw new RangeError('play-off scenarios cannot contain missing rows');
    const pair = {
      higherTeamId: scenario.higherTeamId,
      lowerTeamId: scenario.lowerTeamId,
      higherHome: copyRates(scenario.higherHome),
      higherSeedShootoutWinProbability: scenario.higherSeedShootoutWinProbability,
    };
    if (scenario.kind === 'title') return { ...pair, kind: 'title' };
    if (scenario.kind === 'survival')
      return { ...pair, kind: 'survival', lowerHome: copyRates(scenario.lowerHome) };
    throw new RangeError('play-off scenarios must be title or survival');
  }).sort(
    (left, right) =>
      Number(left.kind === 'survival') - Number(right.kind === 'survival') ||
      left.higherTeamId - right.higherTeamId ||
      left.lowerTeamId - right.lowerTeamId,
  );
}

function playOffKey(
  kind: SerieAPlayOffScenario['kind'],
  higherTeamId: number,
  lowerTeamId: number,
): string {
  return kind + ':' + higherTeamId + ':' + lowerTeamId;
}

export function prepareSerieAPlayOffs(
  teamIds: readonly number[],
  scenarios: readonly SerieAPlayOffScenario[],
  sampling: Readonly<PoissonDistributionOptions>,
) {
  const roster = new Set(teamIds);
  const samplers = new Map<string, KnockoutSampler | null>();
  const tailByKind = { title: 0, survival: 0 };
  for (const scenario of scenarios) {
    const { kind, higherTeamId, lowerTeamId, higherHome } = scenario;
    const key = playOffKey(kind, higherTeamId, lowerTeamId);
    if (
      higherTeamId === lowerTeamId ||
      !roster.has(higherTeamId) ||
      !roster.has(lowerTeamId) ||
      samplers.has(key)
    ) {
      throw new RangeError(
        'play-off scenarios require distinct roster clubs and unique ordered pairs per kind',
      );
    }
    const higherHomeLeg = {
      kind: 'forecast' as const,
      homeTeamId: higherTeamId,
      awayTeamId: lowerTeamId,
      ...higherHome,
    };
    const legs: KnockoutLegInput[] =
      kind === 'title'
        ? [{ ...higherHomeLeg, leg: 1 }]
        : [
            {
              kind: 'forecast',
              leg: 1,
              homeTeamId: lowerTeamId,
              awayTeamId: higherTeamId,
              ...scenario.lowerHome,
            },
            { ...higherHomeLeg, leg: 2 },
          ];
    const sampler = createKnockoutSampler({
      firstTeamId: higherTeamId,
      secondTeamId: lowerTeamId,
      legs,
      extraTime: { kind: 'none' },
      penalties: {
        kind: 'forecast',
        firstTeamWinProbability: scenario.higherSeedShootoutWinProbability,
      },
      sampling,
    });
    samplers.set(key, sampler);
    if (sampler !== null)
      tailByKind[kind] = Math.max(tailByKind[kind], sampler.tailUpperBound);
  }
  return {
    hasScenarios: samplers.size !== 0,
    tailUpperBound: tailByKind.title + tailByKind.survival,
    getSampler(
      kind: SerieAPlayOffScenario['kind'],
      higherTeamId: number,
      lowerTeamId: number,
    ) {
      return samplers.get(playOffKey(kind, higherTeamId, lowerTeamId));
    },
  };
}
