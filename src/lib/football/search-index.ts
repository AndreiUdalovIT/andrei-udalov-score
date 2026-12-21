import type { SiteCompetitionCode } from '@/lib/config/competitions';

export type SearchTeam = {
  id: number;
  name: string;
  shortName: string;
  tla: string;
  crest: string | null;
  competitions: SiteCompetitionCode[];
};

export type SearchCompetition = {
  code: SiteCompetitionCode;
  name: string;
  emblem: string | null;
};

export type SearchIndex = {
  teams: SearchTeam[];
  competitions: SearchCompetition[];
};
