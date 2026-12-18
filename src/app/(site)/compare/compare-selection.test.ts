import { describe, expect, it } from 'vitest';

import { compareHref, selectCompareTeams } from './compare-selection';

const teams = [{ id: 57 }, { id: 5 }];

describe('compare team selection', () => {
  it('restores two distinct teams in URL order', () => {
    expect(selectCompareTeams({ a: '57', b: '5' }, teams)).toEqual({ a: 57, b: 5 });
    expect(selectCompareTeams({ a: '5', b: '57' }, teams)).toEqual({ a: 5, b: 57 });
  });

  it('handles empty, invalid and unknown team values', () => {
    expect(selectCompareTeams({}, teams)).toEqual({ a: null, b: null });
    expect(selectCompareTeams({ a: '057', b: '99' }, teams)).toEqual({
      a: null,
      b: null,
    });
    expect(selectCompareTeams({ a: ['57', '5'], b: '5' }, teams)).toEqual({
      a: null,
      b: 5,
    });
  });

  it('keeps only the first slot when both IDs are identical', () => {
    expect(selectCompareTeams({ a: '57', b: '57' }, teams)).toEqual({
      a: 57,
      b: null,
    });
  });

  it('produces links for empty, single-team and swapped selections', () => {
    expect(compareHref({ a: null, b: null })).toBe('/compare');
    expect(compareHref({ a: 57, b: null })).toBe('/compare?a=57');
    expect(compareHref({ a: null, b: 5 })).toBe('/compare?b=5');
    expect(compareHref({ a: 5, b: 57 })).toBe('/compare?a=5&b=57');
  });
});
