import { expect, it } from 'vitest';

import { buildStandingsPaceReferences } from './standings-trend';

it('weights the tournament pace by played matches', () => {
  const references = buildStandingsPaceReferences(
    [
      { position: 1, points: 9, playedGames: 3 },
      { position: 4, points: 3, playedGames: 2 },
      { position: 5, points: 0, playedGames: 0 },
    ],
    4,
  );

  expect(references).toEqual([
    { value: 'average', label: 'Среднее по турниру', pointsPerMatch: 2.4 },
    { value: 'place', label: 'Темп 4-го места', pointsPerMatch: 1.5 },
  ]);
});

it('offers a place reference only when that position has played games', () => {
  const rows = [
    { position: 1, points: 0, playedGames: 1 },
    { position: 8, points: 0, playedGames: 0 },
  ];

  expect(buildStandingsPaceReferences(rows, 8)).toEqual([
    { value: 'average', label: 'Среднее по турниру', pointsPerMatch: 0 },
  ]);
  expect(buildStandingsPaceReferences(rows.slice(1), 8)).toEqual([]);
});
