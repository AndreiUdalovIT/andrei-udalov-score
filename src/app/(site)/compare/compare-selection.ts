import {
  siteCompetitionCodes,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';

export type CompareTeam = {
  id: number;
  name: string;
  shortName: string;
  tla: string;
  crest: string | null;
  competitions: SiteCompetitionCode[];
};

export type CompareSelection = {
  a: number | null;
  b: number | null;
};

export function parseCompareTeamId(value: string | string[] | undefined) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;

  const id = Number(value);
  return id <= 2_147_483_647 ? id : null;
}

export function selectCompareTeams(
  query: { a?: string | string[]; b?: string | string[] },
  teams: readonly Pick<CompareTeam, 'id'>[],
): CompareSelection {
  const ids = new Map(teams.map(({ id }) => [String(id), id]));

  const a = typeof query.a === 'string' ? (ids.get(query.a) ?? null) : null;
  const b = typeof query.b === 'string' ? (ids.get(query.b) ?? null) : null;

  return { a, b: b === a ? null : b };
}

export function selectCompareCompetition(
  first: readonly SiteCompetitionCode[],
  second: readonly SiteCompetitionCode[],
): SiteCompetitionCode | null {
  return (
    siteCompetitionCodes.find(
      (code) => code !== 'CL' && first.includes(code) && second.includes(code),
    ) ?? (first.includes('CL') && second.includes('CL') ? 'CL' : null)
  );
}

export function selectCompareStatCompetitions(
  first: readonly SiteCompetitionCode[],
  second: readonly SiteCompetitionCode[],
): readonly [SiteCompetitionCode | null, SiteCompetitionCode | null] {
  const shared = selectCompareCompetition(first, second);
  if (shared) return [shared, shared];
  return [
    siteCompetitionCodes.find((code) => first.includes(code)) ?? null,
    siteCompetitionCodes.find((code) => second.includes(code)) ?? null,
  ];
}

export function compareHref({ a, b }: CompareSelection) {
  const params = new URLSearchParams();
  if (a !== null) params.set('a', String(a));
  if (b !== null) params.set('b', String(b));

  const query = params.toString();
  return query ? `/compare?${query}` : '/compare';
}
