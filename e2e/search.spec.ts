import { expect, test } from '@playwright/test';

import type { SearchIndex } from '../src/lib/football/search-index';

test('loads the searchable club and competition index from the public endpoint', async ({
  request,
}) => {
  const response = await request.get('/api/search');
  expect(response.ok()).toBe(true);
  const index: SearchIndex = await response.json();

  expect(index.competitions.map(({ code }) => code)).toEqual([
    'PL',
    'PD',
    'BL1',
    'SA',
    'FL1',
    'CL',
  ]);
  expect(index.teams.find(({ id }) => id === 901)).toMatchObject({
    shortName: 'Northbridge',
    tla: 'NOR',
    competitions: ['PL', 'CL'],
  });
  expect(index.teams.find(({ id }) => id === 904)).toMatchObject({
    shortName: 'Hillcrest',
    competitions: [],
  });
});
