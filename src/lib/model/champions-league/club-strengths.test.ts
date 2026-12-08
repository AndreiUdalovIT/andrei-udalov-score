import { describe, expect, it } from 'vitest';

import {
  fitChampionsLeagueClubStrengths,
  fitDomesticLeagueClubStrengths,
  type ClubStrengthMatch,
} from './club-strengths';

const cutoff = new Date('2026-12-07T12:00:00Z');
const millisecondsPerDay = 86_400_000;

function match(
  id: number,
  competitionCode: string,
  daysAgo: number,
  homeTeamId: number,
  awayTeamId: number,
  homeGoals90: number,
  awayGoals90: number,
): ClubStrengthMatch {
  return {
    id,
    competitionCode,
    status: 'FINISHED',
    utcDate: new Date(cutoff.getTime() - daysAgo * millisecondsPerDay),
    lastUpdated: new Date(cutoff.getTime() - (daysAgo - 0.25) * millisecondsPerDay),
    homeTeamId,
    awayTeamId,
    homeGoals90,
    awayGoals90,
  };
}

const european = [
  match(1, 'CL', 30, 1, 2, 1, 1),
  match(2, 'CL', 40, 2, 1, 1, 1),
  match(3, 'CL', 50, 3, 4, 1, 1),
  match(4, 'CL', 60, 4, 3, 1, 1),
];

describe('fitChampionsLeagueClubStrengths', () => {
  it('uses the goal rates for the actual home and away sides', () => {
    const homeAdvantage = european.map((row) => ({ ...row, homeGoals90: 2 }));
    const forecast = fitChampionsLeagueClubStrengths(homeAdvantage, cutoff);

    expect(forecast(1, 2)?.home).toBeGreaterThan(forecast(1, 2)!.away);
    expect(forecast(2, 1)?.home).toBeCloseTo(forecast(1, 2)!.home, 1);
    expect(forecast(1, 99)).toBeNull();
    expect(forecast(1, 1)).toBeNull();
  });

  it('responds more strongly to a change in recent domestic form', () => {
    const results = (age: number) =>
      [0, 7, 14, 21, 28, 35].flatMap((days, index) => [
        match(10 + 4 * index, 'PL', age + days, 1, 3, 0, 3),
        match(11 + 4 * index, 'PL', age + days, 5, 6, 2, 1),
        match(12 + 4 * index, 'BL1', age + days, 2, 4, 3, 0),
        match(13 + 4 * index, 'BL1', age + days, 7, 8, 2, 1),
      ]);
    const older = fitChampionsLeagueClubStrengths(
      [...european, ...results(200)],
      cutoff,
    );
    const recent = fitChampionsLeagueClubStrengths(
      [...european, ...results(3)],
      cutoff,
    );

    expect(recent(1, 2)?.away).toBeGreaterThan(older(1, 2)!.away);
    expect(recent(1, 2)?.home).toBeLessThan(older(1, 2)!.home);
  });

  it('requires Champions League history and excludes games at or after the cutoff', () => {
    const future = match(10, 'CL', 0, 1, 2, 7, 0);
    const lateResult = { ...match(11, 'CL', 2, 1, 2, 7, 0), lastUpdated: cutoff };
    const baseline = fitChampionsLeagueClubStrengths(european, cutoff);
    const withFuture = fitChampionsLeagueClubStrengths(
      [...european, future, lateResult],
      cutoff,
    );

    expect(withFuture(1, 2)).toEqual(baseline(1, 2));
    const domesticOnly = fitChampionsLeagueClubStrengths(
      [match(12, 'PL', 3, 1, 2, 1, 1)],
      cutoff,
    );
    expect(domesticOnly(1, 2)).toBeNull();
  });
});

describe('fitDomesticLeagueClubStrengths', () => {
  it('uses past results from the selected league that were available at the cutoff', () => {
    const domestic = [
      match(20, 'PL', 365, 1, 2, 4, 0),
      match(21, 'PL', 350, 2, 1, 0, 3),
      match(22, 'PL', 330, 1, 2, 3, 0),
    ];
    const discarded = [
      match(23, 'CL', 10, 1, 2, 0, 8),
      match(24, 'PL', -1, 1, 2, 0, 8),
      { ...match(25, 'PL', 2, 1, 2, 0, 8), lastUpdated: cutoff },
    ];

    const baseline = fitDomesticLeagueClubStrengths(domestic, cutoff, 'PL');
    const withDiscarded = fitDomesticLeagueClubStrengths(
      [...domestic, ...discarded],
      cutoff,
      'PL',
    );

    const forecast = baseline(1, 2);
    expect(forecast).not.toBeNull();
    expect(forecast!.home).toBeGreaterThan(forecast!.away);
    expect(withDiscarded(1, 2)).toEqual(forecast);
    expect(fitDomesticLeagueClubStrengths(domestic, cutoff, 'PD')(1, 2)).toBeNull();
  });
});
