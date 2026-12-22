import type { SiteCompetitionCode } from '@/lib/config/competitions';
import type { Outcome, Result } from '@/lib/types/football';

export type FavoriteTeamFixture = {
  id: number;
  homeTeam: string | null;
  awayTeam: string | null;
};

type LastMatch = FavoriteTeamFixture & {
  score: { home: number; away: number } | null;
  result?: Result;
};

type NextMatch = FavoriteTeamFixture & {
  kickoff: string;
  prediction?: {
    percentages: Readonly<Record<Outcome, number>>;
    favorite: Outcome;
  };
};

export type FavoriteTeamCardData = {
  team: {
    id: number;
    name: string;
    fullName?: string;
    crest?: string | null;
    tla?: string | null;
  };
  league?: {
    code: SiteCompetitionCode;
    standing?: { position: number; points: number };
  };
  /** Regulation-time results ordered from oldest to newest. */
  form: readonly Result[];
  lastMatch: LastMatch | null;
  nextMatch: NextMatch | null;
};

// Bound each request's database work. The client can load any number of favorites in batches.
export const favoriteCardBatchSize = 8;

export type FavoriteTeamCardEntry = {
  teamId: number;
  card: FavoriteTeamCardData | null;
  error?: 'unavailable';
};

export type FavoriteTeamCardsResponse = {
  cards: FavoriteTeamCardEntry[];
};
