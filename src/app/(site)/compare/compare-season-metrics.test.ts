import { describe, expect, it } from 'vitest';

import {
  calculateComparePointsPace,
  calculateCompareSeasonMetrics,
} from './compare-season-metrics';

function match(
  id: number,
  overrides: Partial<
    Parameters<typeof calculateCompareSeasonMetrics>[2][number]
  > = {},
) {
  return {
    id,
    utcDate: new Date(Date.UTC(2026, 8, id)),
    stage: 'REGULAR_SEASON',
    status: 'FINISHED',
    homeTeamId: 1,
    awayTeamId: 2,
    homeGoals90: 2,
    awayGoals90: 0,
    ...overrides,
  } as const;
}

describe('compare season metrics', () => {
  it('uses completed main-stage games and regulation scores for both venues', () => {
    const matches = [
      match(3, { homeTeamId: 2, awayTeamId: 1, homeGoals90: 2, awayGoals90: 1 }),
      match(1),
      match(2, { homeGoals90: 1, awayGoals90: 1 }),
      match(4, { status: 'TIMED' }),
      match(5, { stage: 'LAST_16' }),
      match(6, { homeGoals90: null }),
      match(7, { homeTeamId: 3, awayTeamId: 4 }),
      match(8, { awayTeamId: null }),
    ];
    expect(calculateCompareSeasonMetrics(1, 'REGULAR_SEASON', matches)).toEqual({
      playedGames: 3,
      points: 4,
      pointsPerGame: 4 / 3,
      goalsForPerGame: 4 / 3,
      goalsAgainstPerGame: 1,
      cleanSheets: 1 / 3,
      bothScored: 2 / 3,
      over25: 1 / 3,
      form: [
        { id: 1, result: 'W' },
        { id: 2, result: 'D' },
        { id: 3, result: 'L' },
      ],
    });
  });

  it('calculates running points per played match in chronological order', () => {
    const matches = [
      match(3, { homeGoals90: 0, awayGoals90: 2 }),
      match(1),
      match(2, { homeGoals90: 1, awayGoals90: 1 }),
      match(4, { status: 'POSTPONED' }),
      match(5, { stage: 'LAST_16' }),
    ];
    expect(calculateComparePointsPace(1, 'REGULAR_SEASON', matches)).toEqual([
      3,
      2,
      4 / 3,
    ]);
    expect(calculateComparePointsPace(2, 'REGULAR_SEASON', matches)).toEqual([
      0,
      0.5,
      4 / 3,
    ]);
    expect(calculateComparePointsPace(3, 'REGULAR_SEASON', matches)).toEqual([]);
  });

  it('reports absent rates for a team without finished games', () => {
    const result = calculateCompareSeasonMetrics(1, 'LEAGUE_STAGE', [match(1)]);
    expect(result.playedGames).toBe(0);
    expect(result.points).toBeNull();
    expect(result.pointsPerGame).toBeNull();
    expect(result.cleanSheets).toBeNull();
    expect(result.form).toEqual([]);
  });

  it('keeps only the five latest form results in chronological order', () => {
    const matches = [7, 6, 5, 4, 3, 2, 1].map((id) => match(id));
    const result = calculateCompareSeasonMetrics(1, 'REGULAR_SEASON', matches);
    expect(result.form.map(({ id }) => id)).toEqual([3, 4, 5, 6, 7]);
    expect(result.playedGames).toBe(7);
  });
});
