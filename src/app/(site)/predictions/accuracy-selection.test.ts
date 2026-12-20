import { describe, expect, it } from 'vitest';

import { accuracyHref, selectAccuracy } from './accuracy-selection';

describe('prediction accuracy selection', () => {
  it('accepts a site competition and period', () => {
    expect(selectAccuracy({ comp: 'cl', period: 'd30' })).toEqual({
      competition: 'CL',
      period: 'd30',
    });
  });

  it.each([
    {},
    { comp: 'elc', period: 'unknown' },
    { comp: ['pl', 'cl'], period: ['d7', 'd30'] },
  ])('defaults invalid and repeated parameters: %j', (query) => {
    expect(selectAccuracy(query)).toEqual({ competition: null, period: 'season' });
  });

  it('keeps the selected period and competition in the URL', () => {
    expect(accuracyHref({ competition: null, period: 'season' })).toBe(
      '/predictions?tab=accuracy',
    );
    expect(accuracyHref({ competition: 'PL', period: 'd7' })).toBe(
      '/predictions?tab=accuracy&comp=pl&period=d7',
    );
  });
});
