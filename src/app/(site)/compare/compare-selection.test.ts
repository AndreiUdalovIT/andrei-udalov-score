import { describe, expect, it } from 'vitest';

import {
  compareHref,
  selectCompareCompetition,
  selectCompareTeams,
} from './compare-selection';

const teams = [{ id: 57 }, { id: 5 }];

describe('shared competition for a comparison', () => {
  it('prefers a shared domestic league even when both clubs also play in CL', () => {
    expect(selectCompareCompetition(['CL', 'PL'], ['PL', 'CL'])).toBe('PL');
  });

  it('uses CL when it is the only shared tournament', () => {
    expect(selectCompareCompetition(['PL', 'CL'], ['SA', 'CL'])).toBe('CL');
  });

  it('returns no context for clubs without a shared tournament', () => {
    expect(selectCompareCompetition(['BL1'], ['PD'])).toBeNull();
    expect(selectCompareCompetition([], ['PL', 'CL'])).toBeNull();
  });
});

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
