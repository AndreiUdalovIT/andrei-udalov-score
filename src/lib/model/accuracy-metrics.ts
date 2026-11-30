import type { VenueMatch } from '@/lib/football/venue-stats';
import type { Outcome } from '@/lib/types/football';

import type { MatchProbabilities } from './match-probabilities';
import { assessPredictionResult } from './prediction-result';

type OutcomePrediction = Pick<
  MatchProbabilities,
  'outcomes' | 'favorite' | 'tailUpperBound'
>;

export type MatchAccuracyRow = Readonly<{
  matchId: number;
  match: Readonly<VenueMatch>;
  prediction: Readonly<OutcomePrediction> | null;
}>;

const OUTCOMES = ['home', 'draw', 'away'] as const;
const NORMAL_95_QUANTILE = 1.959963984540054;
const PROBABILITY_ROUND_OFF = 1e-12;

/** Two-sided Wilson score interval for a binomial proportion. */
function wilsonInterval(accuracy: number, sampleSize: number) {
  const weight = NORMAL_95_QUANTILE ** 2 / sampleSize;
  const denominator = 1 + weight;
  const center = (accuracy + weight / 2) / denominator;
  const halfWidth =
    (NORMAL_95_QUANTILE / denominator) *
    Math.sqrt((accuracy * (1 - accuracy) + weight / 4) / sampleSize);
  return {
    lower: Math.max(0, center - halfWidth),
    upper: Math.min(1, center + halfWidth),
  };
}

function scoreOutcomeBrier(
  prediction: Readonly<OutcomePrediction>,
  actual: Outcome,
) {
  const { outcomes, favorite, tailUpperBound } = prediction;
  if (
    !outcomes ||
    !OUTCOMES.includes(favorite) ||
    !Number.isFinite(tailUpperBound) ||
    tailUpperBound < 0 ||
    tailUpperBound >= 1
  ) {
    throw new RangeError('invalid outcome prediction');
  }

  let retainedMass = 0;
  for (const outcome of OUTCOMES) {
    const probability = outcomes[outcome];
    if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
      throw new RangeError(
        'outcome probabilities must be finite and between zero and one',
      );
    }
    retainedMass += probability;
  }
  if (
    retainedMass <= 0 ||
    retainedMass > 1 + PROBABILITY_ROUND_OFF ||
    retainedMass + tailUpperBound < 1 - PROBABILITY_ROUND_OFF
  ) {
    throw new RangeError(
      'outcome probabilities do not match the retained mass bound',
    );
  }

  // Condition on the retained Poisson score mass, before display rounding.
  // Use the sum of squared errors across the three outcomes (range 0–2).
  return OUTCOMES.reduce(
    (score, outcome) =>
      score + (outcomes[outcome] / retainedMass - Number(outcome === actual)) ** 2,
    0,
  );
}

/**
 * Score one prediction per match from a single model version and source.
 * The caller supplies the selected prematch snapshots. Include only completed
 * 90-minute results with a prediction and use that sample for all metrics.
 * The 95% Wilson interval uses a binomial approximation for outcome hits.
 */
export function summarizeMatchAccuracy(rows: readonly MatchAccuracyRow[]) {
  const seen = new Set<number>();
  let sampleSize = 0;
  let correctCount = 0;
  let homeWinCount = 0;
  let brierSum = 0;
  for (const { matchId, match, prediction } of rows) {
    if (seen.has(matchId)) {
      throw new RangeError('accuracy match IDs must be unique');
    }
    seen.add(matchId);
    if (prediction === null) continue;

    const assessment = assessPredictionResult(match, prediction.favorite);
    if (assessment === null) continue;

    brierSum += scoreOutcomeBrier(prediction, assessment.outcome);
    sampleSize += 1;
    if (assessment.correct) correctCount += 1;
    if (assessment.outcome === 'home') homeWinCount += 1;
  }

  const counts = { sampleSize, correctCount };
  if (sampleSize === 0) return { ...counts, metrics: null };

  const accuracy = correctCount / sampleSize;
  return {
    ...counts,
    metrics: {
      accuracy,
      accuracyInterval95: wilsonInterval(accuracy, sampleSize),
      brierScore: brierSum / sampleSize,
      baselines: {
        uniformBrierScore: 2 / 3,
        alwaysHome: {
          accuracy: homeWinCount / sampleSize,
          brierScore: (2 * (sampleSize - homeWinCount)) / sampleSize,
        },
      },
    },
  };
}
