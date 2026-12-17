import { describe, expect, it } from 'vitest';

import { groupChampionsLeagueBracket } from './champions-league-bracket';

function fixture(
  matchId: number,
  stage: string,
  kickoff: string,
  homeTeamId: number | null,
  awayTeamId: number | null,
) {
  return { matchId, stage, utcDate: new Date(kickoff), homeTeamId, awayTeamId };
}

describe('Champions League bracket fixtures', () => {
  it('uses the fixtures after the league phase starts and orders a verified tie by kickoff', () => {
    const rounds = groupChampionsLeagueBracket(
      [
        fixture(1, 'PLAYOFFS', '2026-08-25', 1, 2),
        fixture(2, 'LEAGUE_STAGE', '2026-09-10', 1, 2),
        fixture(4, 'PLAYOFFS', '2027-02-24', 2, 1),
        fixture(3, 'PLAYOFFS', '2027-02-17', 1, 2),
        fixture(5, 'LAST_16', '2027-03-10', 1, null),
        fixture(6, 'FINAL', '2027-06-05', 3, 4),
      ],
      true,
    );

    expect(
      rounds.map(({ stage, ties }) => [
        stage,
        ties.map((legs) => legs.map(({ matchId }) => matchId)),
      ]),
    ).toEqual([
      ['PLAYOFFS', [[3, 4]]],
      ['LAST_16', [[5]]],
      ['QUARTER_FINALS', []],
      ['SEMI_FINALS', []],
      ['FINAL', [[6]]],
    ]);
  });

  it('keeps incomplete or conflicting fixtures separate', () => {
    const rounds = groupChampionsLeagueBracket(
      [
        fixture(1, 'LAST_16', '2027-03-10', 1, 2),
        fixture(2, 'LAST_16', '2027-03-17', 1, 2),
        fixture(3, 'LAST_16', '2027-03-10', 3, null),
        fixture(4, 'LAST_16', '2027-03-17', null, 3),
      ],
      true,
    );
    expect(
      rounds
        .find(({ stage }) => stage === 'LAST_16')
        ?.ties.map((legs) => legs.map(({ matchId }) => matchId)),
    ).toEqual([[1], [3], [2], [4]]);
  });

  it('omits play-offs from the old group format and does not infer a phase from qualifying matches', () => {
    const matches = [fixture(1, 'PLAYOFFS', '2026-08-25', 1, 2)];
    expect(
      groupChampionsLeagueBracket(matches, false).map(({ stage }) => stage),
    ).toEqual(['LAST_16', 'QUARTER_FINALS', 'SEMI_FINALS', 'FINAL']);
    expect(groupChampionsLeagueBracket(matches, true)[0]?.ties).toEqual([]);
  });
});
