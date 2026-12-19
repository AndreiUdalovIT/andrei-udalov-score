import type { VenueMatch } from '@/lib/football/venue-stats';
import type { Result } from '@/lib/types/football';

type SeasonMatch = VenueMatch & {
  id: number;
  utcDate: Date;
  stage: string | null;
};

export function calculateCompareSeasonMetrics(
  teamId: number,
  stage: string,
  matches: readonly SeasonMatch[],
) {
  const games = matches
    .flatMap((match) => {
      const { homeTeamId, awayTeamId, homeGoals90, awayGoals90 } = match;
      if (
        match.stage !== stage ||
        match.status !== 'FINISHED' ||
        homeTeamId === null ||
        awayTeamId === null ||
        homeTeamId === awayTeamId ||
        (homeTeamId !== teamId && awayTeamId !== teamId) ||
        homeGoals90 === null ||
        awayGoals90 === null ||
        homeGoals90 < 0 ||
        awayGoals90 < 0
      ) {
        return [];
      }
      const home = homeTeamId === teamId;
      return [
        {
          id: match.id,
          kickoff: match.utcDate.getTime(),
          goalsFor: home ? homeGoals90 : awayGoals90,
          goalsAgainst: home ? awayGoals90 : homeGoals90,
        },
      ];
    })
    .sort((a, b) => a.kickoff - b.kickoff || a.id - b.id);

  let points = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  let cleanSheets = 0;
  let bothScored = 0;
  let over25 = 0;
  const form: { id: number; result: Result }[] = [];

  for (const game of games) {
    const { goalsFor: scored, goalsAgainst: conceded } = game;
    const result = scored > conceded ? 'W' : scored === conceded ? 'D' : 'L';
    points += result === 'W' ? 3 : result === 'D' ? 1 : 0;
    goalsFor += scored;
    goalsAgainst += conceded;
    cleanSheets += Number(conceded === 0);
    bothScored += Number(scored > 0 && conceded > 0);
    over25 += Number(scored + conceded > 2);
    form.push({ id: game.id, result });
  }

  const playedGames = games.length;
  const perGame = (value: number) => (playedGames ? value / playedGames : null);
  return {
    playedGames,
    points: playedGames ? points : null,
    pointsPerGame: perGame(points),
    goalsForPerGame: perGame(goalsFor),
    goalsAgainstPerGame: perGame(goalsAgainst),
    cleanSheets: perGame(cleanSheets),
    bothScored: perGame(bothScored),
    over25: perGame(over25),
    form: form.slice(-5),
  };
}
