import {
  competitionConfig,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';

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

export type SearchResult =
  (SearchTeam & { kind: 'team' }) | (SearchCompetition & { kind: 'competition' });

const latinEquivalents: Readonly<Record<string, string>> = {
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ı: 'i',
};

const competitionAliases: Record<SiteCompetitionCode, readonly string[]> = {
  PL: ['EPL', 'English Premier League', 'Английская премьер-лига'],
  PD: ['La Liga', 'Primera División'],
  BL1: ['Bundesliga'],
  SA: ['Serie A'],
  FL1: ['Ligue 1'],
  CL: ['UCL', 'Champions League', 'ЛЧ'],
};

const collator = new Intl.Collator('ru-RU', { numeric: true, sensitivity: 'base' });
const resultLimit = 20;

/** Fold Latin accents and ё while retaining other Cyrillic letters. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/\p{Script=Latin}\p{M}*/gu, (letter) => {
      const plain = letter.normalize('NFD').replace(/\p{M}/gu, '');
      return latinEquivalents[plain] ?? plain;
    })
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function matchRank(
  value: string,
  query: string,
  compactQuery: string,
  terms: string[],
) {
  const field = normalizeSearchText(value);
  const compact = field.replaceAll(' ', '');
  if (field === query || compact === compactQuery) return 0;
  if (field.startsWith(query) || compact.startsWith(compactQuery)) return 1;

  const words = field.split(' ');
  if (terms.every((term) => words.some((word) => word.startsWith(term)))) return 2;
  if (terms.every((term) => field.includes(term))) return 3;
  return Infinity;
}

export function findSearchResults(
  index: SearchIndex,
  query: string,
  limit = resultLimit,
): SearchResult[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];

  const compact = normalized.replaceAll(' ', '');
  const terms = normalized.split(' ');
  const candidates = [
    ...index.teams.map((team) => ({
      result: { ...team, kind: 'team' as const },
      fields: [team.name, team.shortName, team.tla],
      label: team.shortName,
      key: String(team.id),
      inactive: team.competitions.length === 0,
    })),
    ...index.competitions.map((competition) => ({
      result: { ...competition, kind: 'competition' as const },
      fields: [
        competition.name,
        competition.code,
        competitionConfig[competition.code].label,
        ...competitionAliases[competition.code],
      ],
      label: competitionConfig[competition.code].label,
      key: competition.code,
      inactive: false,
    })),
  ];

  return candidates
    .map((candidate) => ({
      ...candidate,
      rank: Math.min(
        ...candidate.fields.map((field) =>
          matchRank(field, normalized, compact, terms),
        ),
      ),
    }))
    .filter(({ rank }) => Number.isFinite(rank))
    .sort(
      (left, right) =>
        left.rank - right.rank ||
        Number(left.inactive) - Number(right.inactive) ||
        collator.compare(left.label, right.label) ||
        collator.compare(left.key, right.key),
    )
    .slice(0, limit)
    .map(({ result }) => result);
}

/** Team selection can show all matching clubs, including historical participants. */
export function findTeamOptions(
  index: SearchIndex,
  query: string,
  competition: SiteCompetitionCode | 'all',
): SearchTeam[] {
  const teams = index.teams.filter(
    (team) => competition === 'all' || team.competitions.includes(competition),
  );

  if (query.trim()) {
    return findSearchResults(
      { teams, competitions: [] },
      query,
      teams.length,
    ).filter((result) => result.kind === 'team');
  }

  return teams.sort(
    (left, right) =>
      Number(left.competitions.length === 0) -
        Number(right.competitions.length === 0) ||
      collator.compare(left.shortName, right.shortName) ||
      left.id - right.id,
  );
}
