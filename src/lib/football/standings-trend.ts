import type { StandingsSnapshotSource } from '@/server/db/schema';
import type { getCompetitionStandingsHistory } from '@/server/queries/standings-history';

export type StandingsTrendPoint = {
  position: number;
  points: number;
  playedGames: number;
  won: number;
  draw: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  capturedAt: string;
  source: StandingsSnapshotSource;
};

export type StandingsTrendSeries = {
  team: { id: number; name: string };
  rounds: readonly (StandingsTrendPoint | null)[];
};

export function buildStandingsTrendSeries(
  {
    coverage,
    snapshots,
  }: Awaited<ReturnType<typeof getCompetitionStandingsHistory>>,
  teams: readonly StandingsTrendSeries['team'][],
): StandingsTrendSeries[] {
  const availableRounds = new Set(coverage?.availableMatchdays);
  const snapshotsByRound = new Map(
    snapshots.flatMap((snapshot) =>
      snapshot.matchday !== null && availableRounds.has(snapshot.matchday)
        ? [[snapshot.matchday, snapshot] as const]
        : [],
    ),
  );
  const rounds = Array.from(
    { length: coverage?.throughMatchday ?? 0 },
    (_, index) => index + 1,
  );
  return teams.map((team) => ({
    team,
    rounds: rounds.map((round) => {
      const snapshot = snapshotsByRound.get(round);
      const row = snapshot?.rows.find(({ teamId }) => teamId === team.id);
      return snapshot && row
        ? {
            position: row.position,
            points: row.points,
            playedGames: row.playedGames,
            won: row.won,
            draw: row.draw,
            lost: row.lost,
            goalsFor: row.goalsFor,
            goalsAgainst: row.goalsAgainst,
            capturedAt: snapshot.capturedAt.toISOString(),
            source: snapshot.source,
          }
        : null;
    }),
  }));
}

export type StandingsPaceReference = {
  value: 'average' | 'place';
  label: string;
  pointsPerMatch: number;
};

export function buildStandingsPaceReferences(
  rows: readonly Pick<StandingsTrendPoint, 'position' | 'points' | 'playedGames'>[],
  referencePlace: number,
): StandingsPaceReference[] {
  let totalPoints = 0;
  let playedGames = 0;
  for (const row of rows) {
    if (row.playedGames === 0) continue;
    totalPoints += row.points;
    playedGames += row.playedGames;
  }
  if (playedGames === 0) return [];

  const references: StandingsPaceReference[] = [
    {
      value: 'average',
      label: 'Среднее по турниру',
      pointsPerMatch: totalPoints / playedGames,
    },
  ];
  const placed = rows.find(
    (row) => row.position === referencePlace && row.playedGames > 0,
  );
  if (placed) {
    references.push({
      value: 'place',
      label: `Темп ${referencePlace}-го места`,
      pointsPerMatch: placed.points / placed.playedGames,
    });
  }
  return references;
}
