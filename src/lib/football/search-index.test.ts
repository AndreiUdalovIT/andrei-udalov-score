import { describe, expect, it } from 'vitest';

import {
  findSearchResults,
  findTeamOptions,
  normalizeSearchText,
  type SearchIndex,
  type SearchTeam,
} from './search-index';

const team = (
  id: number,
  name: string,
  shortName: string,
  tla: string,
  active = true,
): SearchTeam => ({
  id,
  name,
  shortName,
  tla,
  crest: null,
  competitions: active ? ['CL'] : [],
});

const psg = team(1, 'Paris Saint-Germain FC', 'PSG', 'PSG');
const glimt = team(2, 'FK Bodø/Glimt', 'Bodø/Glimt', 'BOD');
const copenhagen = team(3, 'FC København', 'København', 'KOB');
const lyon = team(4, 'Olympique Lyonnais', 'Lyon', 'LYO');
const santos = team(5, 'São Paulo FC', 'São Paulo', 'SAO', false);

const index: SearchIndex = {
  teams: [psg, glimt, copenhagen, lyon, santos],
  competitions: [
    { code: 'PL', name: 'Premier League', emblem: null },
    { code: 'PD', name: 'Primera Division', emblem: null },
    { code: 'BL1', name: 'Bundesliga', emblem: null },
    { code: 'SA', name: 'Serie A', emblem: null },
    { code: 'FL1', name: 'Ligue 1', emblem: null },
    { code: 'CL', name: 'UEFA Champions League', emblem: null },
  ],
};

describe('search normalization', () => {
  it.each([
    ['  Paris—Saint-Germain  ', 'paris saint germain'],
    ['Bodø/Glimt', 'bodo glimt'],
    ['København', 'kobenhavn'],
    ['Łódź', 'lodz'],
    ['İstanbul', 'istanbul'],
    ['Straße', 'strasse'],
    ['СЁР И ЙОРК', 'сер и йорк'],
  ])('normalizes %s to %s', (value, normalized) => {
    expect(normalizeSearchText(value)).toBe(normalized);
  });
});

describe('search result ranking', () => {
  it.each([
    ['PSG', psg],
    ['p.s.g.', psg],
    ['saint par', psg],
    ['BODO glimt', glimt],
    ['kobenhavn', copenhagen],
    ['LYO', lyon],
    ['sao paulo', santos],
  ])('matches full names, short names and TLA: %s', (query, expected) => {
    expect(findSearchResults(index, query)[0]).toEqual({
      ...expected,
      kind: 'team',
    });
  });

  it.each([
    ['АПЛ', 'PL'],
    ['EPL', 'PL'],
    ['la liga', 'PD'],
    ['bundesliga', 'BL1'],
    ['Serie A', 'SA'],
    ['лига 1', 'FL1'],
    ['UCL', 'CL'],
    ['ЛЧ', 'CL'],
  ])('matches competition names and aliases: %s', (query, code) => {
    expect(findSearchResults(index, query)[0]).toMatchObject({
      kind: 'competition',
      code,
    });
  });

  it('ranks exact matches before prefixes and current teams before historical ties', () => {
    const current = team(901, 'United FC', 'United', 'UNI');
    const historical = team(902, 'United FC', 'United', 'UNI', false);
    const prefix = team(903, 'United City FC', 'United City', 'UNC');
    const substring = team(904, 'Westfield United FC', 'Westfield United', 'WES');
    expect(
      findSearchResults(
        { teams: [historical, substring, prefix, current], competitions: [] },
        'united',
      ).map((result) => (result.kind === 'team' ? result.id : result.code)),
    ).toEqual([901, 902, 903, 904]);
  });

  it('returns nothing for empty, punctuation-only and unmatched queries', () => {
    expect(findSearchResults(index, '  ')).toEqual([]);
    expect(findSearchResults(index, '...')).toEqual([]);
    expect(findSearchResults(index, 'missing team')).toEqual([]);
  });

  it('limits broad results and orders identical names deterministically', () => {
    const teams = Array.from({ length: 25 }, (_, offset) =>
      team(25 - offset, 'Example Club', 'Example', 'EXA'),
    );
    const results = findSearchResults({ teams, competitions: [] }, 'example');
    expect(results).toHaveLength(20);
    expect(
      results.map((result) => (result.kind === 'team' ? result.id : result.code)),
    ).toEqual(Array.from({ length: 20 }, (_, offset) => offset + 1));
  });
});

describe('team picker options', () => {
  it('filters by current competition and keeps historical clubs available in All', () => {
    expect(findTeamOptions(index, '', 'CL').map(({ id }) => id)).toEqual([
      2, 3, 4, 1,
    ]);
    expect(findTeamOptions(index, '', 'all').at(-1)?.id).toBe(5);
    expect(findTeamOptions(index, 'sao paulo', 'CL')).toEqual([]);
    expect(findTeamOptions(index, 'sao paulo', 'all')[0]?.id).toBe(5);
  });

  it('reuses ranked search without the palette limit or league results', () => {
    const teams = Array.from({ length: 25 }, (_, offset) =>
      team(25 - offset, 'Example Club', 'Example', 'EXA'),
    );
    expect(
      findTeamOptions({ teams, competitions: index.competitions }, 'example', 'all'),
    ).toHaveLength(25);
    expect(findTeamOptions(index, 'ЛЧ', 'all')).toEqual([]);
    expect(findTeamOptions(index, 'BODO glimt', 'CL')[0]?.id).toBe(2);
  });
});
