import { describe, expect, it } from 'vitest';

import {
  parseRecentSearches,
  resolveRecentSearches,
  searchResultKey,
} from './search-history';
import type { SearchIndex } from './search-index';

const index: SearchIndex = {
  teams: [
    {
      id: 901,
      name: 'Northbridge FC',
      shortName: 'Northbridge',
      tla: 'NOR',
      crest: null,
      competitions: ['PL'],
    },
  ],
  competitions: [{ code: 'PL', name: 'Premier League', emblem: null }],
};

describe('recent searches', () => {
  it('validates identifiers and competition codes, removes duplicates and extra fields', () => {
    expect(
      parseRecentSearches([
        null,
        { kind: 'team', id: -1 },
        { kind: 'team', id: '901' },
        { kind: 'team', id: 2_147_483_648 },
        { kind: 'team', id: 1.5 },
        { kind: 'team', id: 901, name: 'Old name' },
        { kind: 'competition', code: 'ELC' },
        { kind: 'competition', code: 'PL' },
        { kind: 'team', id: 901 },
        { kind: 'competition', code: 'PL' },
      ]),
    ).toEqual([
      { kind: 'team', id: 901 },
      { kind: 'competition', code: 'PL' },
    ]);
  });

  it('keeps the first six unique valid entries', () => {
    expect(
      parseRecentSearches(
        Array.from({ length: 10 }, (_, i) => ({ kind: 'team', id: i + 1 })),
      ),
    ).toHaveLength(6);
    expect(parseRecentSearches({})).toEqual([]);
  });

  it('resolves saved IDs against the current index in history order', () => {
    const results = resolveRecentSearches(index, [
      { kind: 'competition', code: 'PL' },
      { kind: 'team', id: 999 },
      { kind: 'team', id: 901 },
      { kind: 'competition', code: 'CL' },
    ]);
    expect(results.map(searchResultKey)).toEqual(['competition-PL', 'team-901']);
    expect(results[1]).toMatchObject({ name: 'Northbridge FC', crest: null });
  });
});
