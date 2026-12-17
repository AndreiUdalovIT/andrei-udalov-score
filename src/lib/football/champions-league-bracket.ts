import { orderTwoLegFixtures } from '@/lib/model/champions-league/knockout-fixtures';
import {
  championsLeagueKnockoutStages,
  type ChampionsLeagueKnockoutObservation,
} from '@/lib/model/champions-league/knockout-observation';

type Fixture = Pick<
  ChampionsLeagueKnockoutObservation,
  'matchId' | 'utcDate' | 'homeTeamId' | 'awayTeamId'
> & { stage: string };

export function groupChampionsLeagueBracket<T extends Fixture>(
  fixtures: readonly T[],
  hasPlayOffs: boolean,
) {
  // A qualifying play-off can also be labelled PLAYOFFS by the provider.
  const leaguePhaseStart = fixtures.reduce(
    (earliest, match) =>
      match.stage === 'LEAGUE_STAGE'
        ? Math.min(earliest, match.utcDate.getTime())
        : earliest,
    Infinity,
  );
  const stages = hasPlayOffs
    ? championsLeagueKnockoutStages
    : championsLeagueKnockoutStages.filter((stage) => stage !== 'PLAYOFFS');

  return stages.map((stage) => {
    const matches = fixtures.filter(
      (match) =>
        match.stage === stage &&
        (stage !== 'PLAYOFFS' || match.utcDate.getTime() > leaguePhaseStart),
    );
    const byPair = Map.groupBy(matches, ({ matchId, homeTeamId, awayTeamId }) =>
      homeTeamId === null || awayTeamId === null
        ? `match:${matchId}`
        : `${Math.min(homeTeamId, awayTeamId)}:${Math.max(homeTeamId, awayTeamId)}`,
    );
    const ties = Array.from(byPair.values()).flatMap<readonly [T] | readonly [T, T]>(
      (group) => {
        const pair = stage === 'FINAL' ? null : orderTwoLegFixtures(group);
        // Keep unpaired matches visible without inferring an order for their legs.
        return pair ? [pair] : group.map((match) => [match] as const);
      },
    );
    ties.sort(
      ([first], [second]) =>
        first.utcDate.getTime() - second.utcDate.getTime() ||
        first.matchId - second.matchId,
    );
    return { stage, ties };
  });
}
