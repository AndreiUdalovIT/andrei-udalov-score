import type { VenueMatch } from '@/lib/football/venue-stats';
import type { Outcome } from '@/lib/types/football';

import type { MatchProbabilities, MostLikelyScore } from './match-probabilities';
import { assessPredictionResult } from './prediction-result';

type ScoreCandidate = Pick<MostLikelyScore, 'homeGoals' | 'awayGoals'>;
type OutcomePrediction = Pick<
  MatchProbabilities,
  'outcomes' | 'favorite' | 'tailUpperBound'
> & { topScores?: readonly ScoreCandidate[] | null };

export type MatchAccuracyRow = Readonly<{
  matchId: number;
  match: Readonly<VenueMatch>;
  prediction: Readonly<OutcomePrediction> | null;
}>;

const OUTCOMES = ['home', 'draw', 'away'] as const;
const CALIBRATION_BIN_COUNT = 10;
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

function normalizeOutcomeProbabilities(
  prediction: Readonly<OutcomePrediction>,
): Record<Outcome, number> {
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
  return {
    home: outcomes.home / retainedMass,
    draw: outcomes.draw / retainedMass,
    away: outcomes.away / retainedMass,
  };
}

type CalibrationBinTotals = {
  count: number;
  probabilitySum: number;
  observedCount: number;
};

function createCalibrationBins(): CalibrationBinTotals[] {
  return Array.from({ length: CALIBRATION_BIN_COUNT }, () => ({
    count: 0,
    probabilitySum: 0,
    observedCount: 0,
  }));
}

/** Intervals include their lower bound. Only the final bin also includes its upper bound. */
function summarizeCalibrationBins(totals: readonly CalibrationBinTotals[]) {
  return totals.map(({ count, probabilitySum, observedCount }, index) => ({
    lower: index / CALIBRATION_BIN_COUNT,
    upper: (index + 1) / CALIBRATION_BIN_COUNT,
    count,
    meanProbability: count === 0 ? null : probabilitySum / count,
    observedFrequency: count === 0 ? null : observedCount / count,
  }));
}

function assessTopThreeScore(
  match: Readonly<VenueMatch>,
  scores: OutcomePrediction['topScores'],
): boolean | null {
  if (scores == null) return null;
  if (!Array.isArray(scores)) throw new RangeError('invalid forecast score list');
  if (scores.length === 0) return null;

  let hit = false;
  for (const score of scores.slice(0, 3)) {
    if (
      score == null ||
      !Number.isSafeInteger(score.homeGoals) ||
      !Number.isSafeInteger(score.awayGoals) ||
      score.homeGoals < 0 ||
      score.awayGoals < 0
    ) {
      throw new RangeError('forecast scores must be non-negative safe integers');
    }
    if (
      score.homeGoals === match.homeGoals90 &&
      score.awayGoals === match.awayGoals90
    ) {
      hit = true;
    }
  }
  return hit;
}

/**
 * Score one prediction per match from a single model version and source.
 * The caller supplies the selected prematch snapshots. Include only completed
 * 90-minute results with a prediction. Exact-score accuracy uses the subset
 * with at least one saved candidate and compares the first three candidates.
 * The 95% Wilson interval uses a binomial approximation for outcome hits.
 * Calibration compares each outcome's predicted probability to its frequency
 * in ten equal-width bins. Empty bins have a count of zero and null rates.
 */
export function summarizeMatchAccuracy(rows: readonly MatchAccuracyRow[]) {
  const seen = new Set<number>();
  const calibration = {
    home: createCalibrationBins(),
    draw: createCalibrationBins(),
    away: createCalibrationBins(),
  };
  let sampleSize = 0;
  let correctCount = 0;
  let homeWinCount = 0;
  let brierSum = 0;
  let topThreeSampleSize = 0;
  let topThreeCorrectCount = 0;
  for (const { matchId, match, prediction } of rows) {
    if (seen.has(matchId)) {
      throw new RangeError('accuracy match IDs must be unique');
    }
    seen.add(matchId);
    if (prediction === null) continue;

    const assessment = assessPredictionResult(match, prediction.favorite);
    if (assessment === null) continue;

    const probabilities = normalizeOutcomeProbabilities(prediction);
    let brier = 0;
    for (const outcome of OUTCOMES) {
      const probability = probabilities[outcome];
      const occurred = Number(outcome === assessment.outcome);
      brier += (probability - occurred) ** 2;

      const index = Math.min(
        CALIBRATION_BIN_COUNT - 1,
        Math.floor(probability * CALIBRATION_BIN_COUNT),
      );
      const bin = calibration[outcome][index]!;
      bin.count += 1;
      bin.probabilitySum += probability;
      bin.observedCount += occurred;
    }

    // Brier uses the sum across the three outcomes (range 0–2).
    brierSum += brier;

    const scoreHit = assessTopThreeScore(match, prediction.topScores);
    if (scoreHit !== null) {
      topThreeSampleSize += 1;
      topThreeCorrectCount += Number(scoreHit);
    }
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
      topThreeScore: {
        sampleSize: topThreeSampleSize,
        correctCount: topThreeCorrectCount,
        accuracy:
          topThreeSampleSize === 0
            ? null
            : topThreeCorrectCount / topThreeSampleSize,
      },
      calibration: {
        home: summarizeCalibrationBins(calibration.home),
        draw: summarizeCalibrationBins(calibration.draw),
        away: summarizeCalibrationBins(calibration.away),
      },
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
