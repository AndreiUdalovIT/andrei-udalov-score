import { afterEach, expect, it, vi } from 'vitest';

import { renderSocialImage } from './social-image';

const first = { name: 'Футбольный клуб «Северное сияние»', tla: 'NOR' };
const second = { name: 'Westfield United Football Club', tla: 'WES' };
const svgUrl = 'https://crests.football-data.org/901.svg';
const pngUrl = 'https://crests.football-data.org/902.png';
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#3264cd"/></svg>';

const page = { label: 'Сравнение команд', detail: 'Статистика и форма' };

async function render(teams: Parameters<typeof renderSocialImage>[0]['teams']) {
  const response = await renderSocialImage({ ...page, teams });
  return Buffer.from(await response.arrayBuffer());
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('embeds PNG and SVG crests from the configured provider', async () => {
  const plain = await render([first, second]);
  const fetchCrest = vi.fn(async (url: URL) =>
    url.href === svgUrl
      ? new Response(svg, { headers: { 'content-type': 'image/svg+xml' } })
      : new Response(Uint8Array.from(plain), {
          headers: { 'content-type': 'image/png' },
        }),
  );
  vi.stubGlobal('fetch', fetchCrest);

  const withCrests = await render([
    { ...first, crest: svgUrl },
    { ...second, crest: pngUrl },
  ]);

  expect(fetchCrest.mock.calls.map(([url]) => url.href)).toEqual([svgUrl, pngUrl]);
  expect(withCrests.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(withCrests.equals(plain)).toBe(false);
});

it('keeps the club-code placeholders when a crest fails or is on another host', async () => {
  const plain = await render([first, second]);
  const fetchCrest = vi.fn(async () => new Response(null, { status: 404 }));
  vi.stubGlobal('fetch', fetchCrest);

  const fallback = await render([
    { ...first, crest: svgUrl },
    { ...second, crest: 'https://example.test/902.png' },
  ]);

  expect(fetchCrest).toHaveBeenCalledExactlyOnceWith(
    new URL(svgUrl),
    expect.objectContaining({ redirect: 'error' }),
  );
  expect(fallback.equals(plain)).toBe(true);
});
