import type { MatchDuration, MatchStatus } from '@/lib/types/football';

type ScoreFields = {
  status: MatchStatus;
  duration: MatchDuration;
  homeGoals: number | null;
  awayGoals: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
};

export function readScoreWithoutShootout({
  status,
  duration,
  homeGoals,
  awayGoals,
  homePenalties,
  awayPenalties,
}: ScoreFields) {
  if (homeGoals === null || awayGoals === null) return null;
  if (duration !== 'PENALTY_SHOOTOUT' && status !== 'PENALTY_SHOOTOUT') {
    return { home: homeGoals, away: awayGoals, penalties: null };
  }
  if (
    homePenalties === null ||
    awayPenalties === null ||
    homePenalties > homeGoals ||
    awayPenalties > awayGoals
  ) {
    return null;
  }
  // The provider includes shootout goals in fullTime.
  return {
    home: homeGoals - homePenalties,
    away: awayGoals - awayPenalties,
    penalties: { home: homePenalties, away: awayPenalties },
  };
}
