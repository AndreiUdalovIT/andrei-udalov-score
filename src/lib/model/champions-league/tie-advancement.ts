import type { ExpectedGoals } from '../expected-goals';
import { calculateMatchProbabilities } from '../match-probabilities';
import type { PoissonDistributionOptions } from '../poisson-distribution';
import { calculateScoreDistribution } from '../score-distribution';

type GoalRates = Pick<ExpectedGoals, 'home' | 'away'>;
type FirstLeg =
  { kind: 'result'; lead: number } | ({ kind: 'forecast' } & GoalRates);

/** Estimate advancement in first-leg home/away order. */
export function calculateTieAdvancement(
  firstLeg: FirstLeg,
  returnRates: GoalRates,
  options: Readonly<PoissonDistributionOptions>,
) {
  const lead = firstLeg.kind === 'result' ? firstLeg.lead : 0;
  // Independent Poisson goals add across the two grounds.
  const aggregate = calculateScoreDistribution(
    returnRates.away + (firstLeg.kind === 'forecast' ? firstLeg.home : 0),
    returnRates.home + (firstLeg.kind === 'forecast' ? firstLeg.away : 0),
    options,
  );
  const extraTime = calculateMatchProbabilities(
    returnRates.away / 3,
    returnRates.home / 3,
    options,
  );
  if (!aggregate || !extraTime) return null;

  let firstWins = 0;
  let secondWins = 0;
  let tied = 0;
  for (const [firstGoals, row] of aggregate.probabilities.entries()) {
    for (const [secondGoals, chance] of row.entries()) {
      const margin = lead + firstGoals - secondGoals;
      if (margin > 0) firstWins += chance;
      else if (margin < 0) secondWins += chance;
      else tied += chance;
    }
  }

  // At a tied aggregate, play 30 minutes at the return venue, then use an even shootout.
  const { home, draw, away } = extraTime.outcomes;
  firstWins += tied * (home + draw / 2);
  secondWins += tied * (away + draw / 2);
  const firstTeam = firstWins / (firstWins + secondWins);
  return { firstTeam, secondTeam: 1 - firstTeam };
}
