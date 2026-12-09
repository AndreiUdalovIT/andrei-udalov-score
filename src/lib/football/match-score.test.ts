import { expect, it } from 'vitest';

import { readScoreWithoutShootout } from './match-score';

const finished = {
  status: 'FINISHED',
  duration: 'PENALTY_SHOOTOUT',
  homeGoals: 7,
  awayGoals: 5,
  homePenalties: 5,
  awayPenalties: 4,
} as const;

it('keeps the on-pitch score and shootout separate', () => {
  expect(readScoreWithoutShootout(finished)).toEqual({
    home: 2,
    away: 1,
    penalties: { home: 5, away: 4 },
  });
});

it('keeps zeroes in the current shootout before the duration changes', () => {
  expect(
    readScoreWithoutShootout({
      ...finished,
      status: 'PENALTY_SHOOTOUT',
      duration: 'REGULAR',
      homeGoals: 1,
      awayGoals: 2,
      homePenalties: 0,
      awayPenalties: 1,
    }),
  ).toEqual({ home: 1, away: 1, penalties: { home: 0, away: 1 } });
});

it('uses the score after extra time when there was no shootout', () => {
  expect(
    readScoreWithoutShootout({
      ...finished,
      duration: 'EXTRA_TIME',
      homeGoals: 2,
      awayGoals: 1,
      homePenalties: null,
      awayPenalties: null,
    }),
  ).toEqual({ home: 2, away: 1, penalties: null });
});

it('withholds the score when the underlying totals are incomplete or inconsistent', () => {
  expect(readScoreWithoutShootout({ ...finished, homeGoals: null })).toBeNull();
  expect(readScoreWithoutShootout({ ...finished, awayPenalties: null })).toBeNull();
  expect(readScoreWithoutShootout({ ...finished, homePenalties: 8 })).toBeNull();
});
