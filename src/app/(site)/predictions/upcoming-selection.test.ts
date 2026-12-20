import { describe, expect, it } from 'vitest';

import type { Outcome } from '@/lib/types/football';

import {
  selectUpcoming,
  sortUpcomingFixtures,
  upcomingHref,
} from './upcoming-selection';

describe('upcoming prediction selection', () => {
  it('accepts a site competition and a recognized sort order', () => {
    expect(selectUpcoming({ comp: 'cl', sort: 'conf' })).toEqual({
      competition: 'CL',
      sort: 'conf',
    });
  });

  it.each([
    {},
    { comp: 'elc', sort: 'unknown' },
    { comp: ['pl', 'cl'], sort: ['even', 'conf'] },
  ])('defaults invalid and repeated parameters: %j', (query) => {
    expect(selectUpcoming(query)).toEqual({ competition: null, sort: 'time' });
  });

  it('preserves independent filter choices in canonical URLs', () => {
    expect(upcomingHref({ competition: null, sort: 'time' })).toBe(
      '/predictions?tab=upcoming',
    );
    expect(upcomingHref({ competition: 'PL', sort: 'even' })).toBe(
      '/predictions?tab=upcoming&comp=pl&sort=even',
    );
    expect(upcomingHref({ competition: null, sort: 'conf' })).toBe(
      '/predictions?tab=upcoming&sort=conf',
    );
  });
});

function fixture(
  id: number,
  hour: string,
  percentages: Record<Outcome, number> | null,
) {
  return {
    id,
    utcDate: new Date(`2026-12-20T${hour}:00:00Z`),
    prediction: percentages ? { percentages } : null,
  };
}

const fixtures = [
  fixture(3, '10', null),
  fixture(2, '12', { home: 41, draw: 20, away: 39 }),
  fixture(5, '09', { home: 70, draw: 20, away: 10 }),
  fixture(4, '11', { home: 45, draw: 35, away: 20 }),
  fixture(1, '09', { home: 10, draw: 20, away: 70 }),
  fixture(6, '09', null),
];

describe('upcoming prediction sorting', () => {
  it.each([
    ['time', [1, 5, 6, 3, 4, 2]],
    ['conf', [1, 5, 4, 2, 6, 3]],
    ['even', [2, 4, 1, 5, 6, 3]],
  ] as const)('sorts by %s with deterministic ties', (sort, order) => {
    expect(sortUpcomingFixtures(fixtures, sort).map(({ id }) => id)).toEqual(order);
    expect(fixtures.map(({ id }) => id)).toEqual([3, 2, 5, 4, 1, 6]);
  });
});
