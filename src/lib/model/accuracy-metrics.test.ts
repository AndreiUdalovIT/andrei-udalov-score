import { describe, expect, it } from 'vitest';

import { summarizeMatchAccuracy, type MatchAccuracyRow } from './accuracy-metrics';
import { calculateMatchProbabilities } from './match-probabilities';

const homePrediction = {
  outcomes: { home: 0.6, draw: 0.25, away: 0.15 },
  favorite: 'home',
  tailUpperBound: 0,
} as const;

function matchRow(
  matchId: number,
  homeGoals90: number,
  awayGoals90: number,
  prediction: MatchAccuracyRow['prediction'] = homePrediction,
): MatchAccuracyRow {
  return {
    matchId,
    match: {
      status: 'FINISHED',
      homeTeamId: 1,
      awayTeamId: 2,
      homeGoals90,
      awayGoals90,
    },
    prediction,
  };
}

describe('summarizeMatchAccuracy', () => {
  it('scores three outcomes and both baselines over the same finished matches', () => {
    const draw = matchRow(2, 0, 0, {
      outcomes: { home: 0.2, draw: 0.5, away: 0.3 },
      favorite: 'draw',
      tailUpperBound: 0,
    });
    const away = matchRow(3, 1, 2);
    const inProgress = matchRow(4, 2, 1);
    const noFinalScore = matchRow(5, 2, 1);
    const result = summarizeMatchAccuracy([
      matchRow(1, 2, 1),
      draw,
      away,
      { ...inProgress, match: { ...inProgress.match, status: 'IN_PLAY' } },
      {
        ...noFinalScore,
        match: { ...noFinalScore.match, homeGoals90: null },
      },
      matchRow(6, 2, 1, null),
    ]);

    expect(result).toMatchObject({
      sampleSize: 3,
      correctCount: 2,
      metrics: {
        accuracy: 2 / 3,
        baselines: {
          uniformBrierScore: 2 / 3,
          alwaysHome: { accuracy: 1 / 3, brierScore: 4 / 3 },
        },
      },
    });
    expect(result.metrics?.brierScore).toBeCloseTo((0.245 + 0.38 + 1.145) / 3, 12);
    expect(result.metrics?.accuracyInterval95.lower).toBeCloseTo(0.2076596, 6);
    expect(result.metrics?.accuracyInterval95.upper).toBeCloseTo(0.9385081, 6);
    for (const bins of Object.values(result.metrics!.calibration)) {
      expect(bins.reduce((count, bin) => count + bin.count, 0)).toBe(
        result.sampleSize,
      );
    }
  });

  it('compares the mean predicted probability with the observed frequency in each outcome bin', () => {
    const { metrics } = summarizeMatchAccuracy([
      matchRow(1, 1, 0, {
        outcomes: { home: 0.2, draw: 0.5, away: 0.3 },
        favorite: 'draw',
        tailUpperBound: 0,
      }),
      matchRow(2, 0, 0, {
        outcomes: { home: 0.25, draw: 0.25, away: 0.5 },
        favorite: 'away',
        tailUpperBound: 0,
      }),
    ]);
    const { home, draw, away } = metrics!.calibration;
    expect(home).toHaveLength(10);
    expect(home[2]).toEqual({
      lower: 0.2,
      upper: 0.3,
      count: 2,
      meanProbability: 0.225,
      observedFrequency: 0.5,
    });
    expect(home[1]).toEqual({
      lower: 0.1,
      upper: 0.2,
      count: 0,
      meanProbability: null,
      observedFrequency: null,
    });
    expect(draw[2]).toMatchObject({
      count: 1,
      meanProbability: 0.25,
      observedFrequency: 1,
    });
    expect(draw[5]).toMatchObject({
      count: 1,
      meanProbability: 0.5,
      observedFrequency: 0,
    });
    expect(away[3]).toMatchObject({
      count: 1,
      meanProbability: 0.3,
      observedFrequency: 0,
    });
    expect(away[5]).toMatchObject({
      count: 1,
      meanProbability: 0.5,
      observedFrequency: 0,
    });
    const overall = metrics!.overallCalibration;
    expect(overall.reduce((count, bin) => count + bin.count, 0)).toBe(6);
    expect(overall[2]).toMatchObject({ count: 3, observedFrequency: 2 / 3 });
    expect(overall[2]?.meanProbability).toBeCloseTo((0.2 + 0.25 + 0.25) / 3);
    expect(overall[5]).toMatchObject({
      count: 2,
      meanProbability: 0.5,
      observedFrequency: 0,
    });
    expect(overall[0]).toMatchObject({
      count: 0,
      meanProbability: null,
      observedFrequency: null,
    });
  });

  it('includes zero in the first bin and one in the final bin', () => {
    const { metrics } = summarizeMatchAccuracy([
      matchRow(1, 0, 1, {
        outcomes: { home: 1, draw: 0, away: 0 },
        favorite: 'home',
        tailUpperBound: 0,
      }),
    ]);
    const { home, draw, away } = metrics!.calibration;
    expect(home[9]).toEqual({
      lower: 0.9,
      upper: 1,
      count: 1,
      meanProbability: 1,
      observedFrequency: 0,
    });
    expect(draw[0]).toMatchObject({
      count: 1,
      meanProbability: 0,
      observedFrequency: 0,
    });
    expect(away[0]).toMatchObject({
      count: 1,
      meanProbability: 0,
      observedFrequency: 1,
    });
  });

  it('compares forecast probabilities, saved favorites and observed outcomes on the scored sample', () => {
    const unfinished = matchRow(4, 1, 0);
    const { metrics } = summarizeMatchAccuracy([
      matchRow(1, 0, 1),
      matchRow(2, 0, 0, {
        outcomes: { home: 0.5, draw: 0.2, away: 0.3 },
        favorite: 'home',
        tailUpperBound: 0,
      }),
      matchRow(3, 1, 0, {
        outcomes: { home: 0.1, draw: 0.3, away: 0.6 },
        favorite: 'away',
        tailUpperBound: 0,
      }),
      { ...unfinished, match: { ...unfinished.match, status: 'IN_PLAY' } },
      matchRow(5, 2, 0, null),
    ]);

    expect(metrics?.outcomeDistribution).toMatchObject({
      home: { favoriteCount: 2, observedCount: 1, observedFrequency: 1 / 3 },
      draw: { favoriteCount: 0, observedCount: 1, observedFrequency: 1 / 3 },
      away: { favoriteCount: 1, observedCount: 1, observedFrequency: 1 / 3 },
    });
    expect(metrics?.outcomeDistribution.home.meanProbability).toBeCloseTo(0.4, 12);
    expect(metrics?.outcomeDistribution.draw.meanProbability).toBeCloseTo(0.25, 12);
    expect(metrics?.outcomeDistribution.away.meanProbability).toBeCloseTo(0.35, 12);

    expect(metrics?.unexpectedResults).toMatchObject({
      probabilityThreshold: 0.2,
      count: 2,
      rate: 2 / 3,
      matches: [
        { matchId: 3, outcome: 'home' },
        { matchId: 1, outcome: 'away' },
      ],
    });
    expect(metrics?.unexpectedResults.matches[0]?.probability).toBeCloseTo(0.1, 12);
    expect(metrics?.unexpectedResults.matches[1]?.probability).toBeCloseTo(0.15, 12);
  });

  it('orders equally unlikely results by match ID and uses probabilities after conditioning', () => {
    const veryUnlikelyDraw = {
      outcomes: { home: 0.6, draw: 0, away: 0.4 },
      favorite: 'home',
      tailUpperBound: 0,
    } as const;
    const { metrics } = summarizeMatchAccuracy([
      matchRow(3, 0, 0, veryUnlikelyDraw),
      matchRow(2, 1, 1, veryUnlikelyDraw),
      matchRow(1, 0, 1, {
        outcomes: { home: 0.5, draw: 0.21, away: 0.19 },
        favorite: 'home',
        tailUpperBound: 0.1,
      }),
    ]);
    expect(metrics?.unexpectedResults.matches).toEqual([
      { matchId: 2, outcome: 'draw', probability: 0 },
      { matchId: 3, outcome: 'draw', probability: 0 },
    ]);
  });

  it('calculates the always-home baseline from the observed home-win rate', () => {
    const rows = Array.from({ length: 25 }, (_, index) =>
      matchRow(index + 1, index < 11 ? 2 : 0, 1),
    );
    expect(summarizeMatchAccuracy(rows).metrics?.baselines.alwaysHome).toEqual({
      accuracy: 0.44,
      brierScore: 1.12,
    });
  });

  it.each([
    { awayGoals: 0, score: 0, lower: 0.2065493144, upper: 1 },
    { awayGoals: 2, score: 2, lower: 0, upper: 0.7934506856 },
  ])(
    'uses Wilson bounds at the extreme accuracy rates with one match',
    (expected) => {
      const row = matchRow(1, 1, expected.awayGoals, {
        outcomes: { home: 1, draw: 0, away: 0 },
        favorite: 'home',
        tailUpperBound: 0,
      });
      const { metrics } = summarizeMatchAccuracy([row]);
      expect(metrics?.brierScore).toBe(expected.score);
      expect(metrics?.accuracyInterval95.lower).toBeCloseTo(expected.lower, 9);
      expect(metrics?.accuracyInterval95.upper).toBeCloseTo(expected.upper, 9);
    },
  );

  it('returns an empty sample when no match can be scored', () => {
    const empty = { sampleSize: 0, correctCount: 0, metrics: null };
    expect(summarizeMatchAccuracy([])).toEqual(empty);
    expect(summarizeMatchAccuracy([matchRow(1, 2, 1, null)])).toEqual(empty);
  });

  it('scores only the first three candidates and excludes absent score lists from their sample', () => {
    const prediction = {
      ...homePrediction,
      topScores: [
        { homeGoals: 2, awayGoals: 0 },
        { homeGoals: 1, awayGoals: 1 },
        { homeGoals: 0, awayGoals: 1 },
        { homeGoals: 3, awayGoals: 2 },
      ],
    };
    const unfinished = matchRow(5, 2, 0, prediction);
    const summary = summarizeMatchAccuracy([
      matchRow(1, 0, 1, prediction),
      matchRow(2, 3, 2, prediction),
      matchRow(3, 2, 0),
      matchRow(4, 2, 0, { ...homePrediction, topScores: [] }),
      { ...unfinished, match: { ...unfinished.match, status: 'IN_PLAY' } },
    ]);

    expect(summary.sampleSize).toBe(4);
    expect(summary.metrics?.topThreeScore).toEqual({
      sampleSize: 2,
      correctCount: 1,
      accuracy: 0.5,
    });
  });

  it('includes a single candidate and returns null accuracy when no scores were saved', () => {
    const match = matchRow(1, 0, 0);
    expect(summarizeMatchAccuracy([match]).metrics?.topThreeScore).toEqual({
      sampleSize: 0,
      correctCount: 0,
      accuracy: null,
    });
    const prediction = calculateMatchProbabilities(0, 0, {
      tailTolerance: 1e-10,
      maxGoals: 64,
    })!;
    expect(
      summarizeMatchAccuracy([{ ...match, prediction }]).metrics?.topThreeScore,
    ).toEqual({
      sampleSize: 1,
      correctCount: 1,
      accuracy: 1,
    });
  });

  it('rejects an invalid score candidate', () => {
    const row = matchRow(1, 2, 0, {
      ...homePrediction,
      topScores: [
        { homeGoals: 2, awayGoals: 0 },
        { homeGoals: -1, awayGoals: 1 },
      ],
    });
    expect(() => summarizeMatchAccuracy([row])).toThrow(
      'forecast scores must be non-negative safe integers',
    );
  });

  it('conditions the saved probabilities on the retained score mass', () => {
    const row = matchRow(1, 0, 1, {
      outcomes: { home: 0.6, draw: 0.2, away: 0.1 },
      favorite: 'home',
      tailUpperBound: 0.1,
    });
    const { metrics } = summarizeMatchAccuracy([row]);
    expect(metrics?.brierScore).toBeCloseTo(104 / 81, 12);
    const bin = metrics?.calibration.home[6];
    expect(bin).toMatchObject({ count: 1, observedFrequency: 0 });
    expect(bin?.meanProbability).toBeCloseTo(2 / 3, 12);
  });

  it('uses the saved favorite even when the displayed home and away percentages tie', () => {
    const prediction = calculateMatchProbabilities(1.5, 1.501, {
      tailTolerance: 1e-10,
      maxGoals: 64,
    })!;
    expect(prediction.percentages.home).toBe(prediction.percentages.away);
    expect(
      summarizeMatchAccuracy([matchRow(1, 0, 1, prediction)]).correctCount,
    ).toBe(1);
  });

  it('rejects duplicate match IDs', () => {
    expect(() =>
      summarizeMatchAccuracy([matchRow(1, 2, 1), matchRow(1, 2, 1, null)]),
    ).toThrow('accuracy match IDs must be unique');
  });

  it.each([
    { ...homePrediction, outcomes: { home: Infinity, draw: 0, away: 0 } },
    { ...homePrediction, outcomes: { home: -0.1, draw: 0.6, away: 0.5 } },
    { ...homePrediction, outcomes: { home: 0, draw: 0, away: 0 } },
    { ...homePrediction, outcomes: { home: 0.5, draw: 0.5, away: 0.5 } },
    { ...homePrediction, outcomes: { home: 0.4, draw: 0.3, away: 0.1 } },
    { ...homePrediction, tailUpperBound: NaN },
  ])('rejects invalid outcome probabilities %#', (prediction) => {
    expect(() => summarizeMatchAccuracy([matchRow(1, 2, 1, prediction)])).toThrow(
      RangeError,
    );
  });
});
