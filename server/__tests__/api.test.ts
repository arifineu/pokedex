import { delay, http, HttpResponse } from 'msw';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type AppOptions } from '../app';
import { calls, countCall, POKEAPI, readFixture } from '../../tests/msw/handlers';
import { server } from '../../tests/msw/server';

// API-only app (no page renderer) with fresh caches per test.
let current: Awaited<ReturnType<typeof createApp>> | undefined;
async function api(options: AppOptions = {}) {
  current = await createApp({ dev: false, ssr: false, ...options });
  return request(current.app);
}
afterEach(async () => {
  await current?.close();
  current = undefined;
});

export const expectError = (res: request.Response, status: number, code: string) => {
  expect(res.status).toBe(status);
  expect(res.body).toEqual({ error: { code, message: expect.any(String) } });
  expect(res.headers['cache-control']).toBe('no-store');
};

describe('GET /api/pokemon/:idOrName', () => {
  it('merges pokemon + species + evolution chain', async () => {
    const res = await (await api()).get('/api/pokemon/pikachu');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=300, s-maxage=86400');
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.body).toMatchObject({
      id: 25,
      name: 'pikachu',
      types: ['electric'],
      height: 0.4,
      weight: 6,
      genus: 'Mouse Pokémon',
      generation: 'generation-i',
      description: expect.stringMatching(/^When several of these POKéMON/),
      abilities: [
        { name: 'static', hidden: false },
        { name: 'lightning-rod', hidden: true },
      ],
      evolution: [
        { id: 172, name: 'pichu' },
        { id: 25, name: 'pikachu' },
        { id: 26, name: 'raichu' },
      ],
      image: { url: '/api/images/pokemon/25?w=475', width: 475, height: 475 },
    });
    expect(res.body.stats).toHaveLength(6);
    // Upstream path: /pokemon/{x} → species (id from species.url) → evolution chain (id from species).
    expect([...calls.keys()].sort()).toEqual(['/evolution-chain/10', '/pokemon', '/pokemon-species/25', '/pokemon/pikachu']);
    expect(res.body.neighbors).toEqual({ prev: { id: 24, name: 'arbok' }, next: { id: 26, name: 'raichu' } });
  });

  it('returns sprites with Showdown GIFs and static PNGs (absolute URLs)', async () => {
    const res = await (await api()).get('/api/pokemon/pikachu');
    const base = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';
    expect(res.body.sprites).toEqual({
      front: `${base}/25.png`,
      back: `${base}/back/25.png`,
      frontAnimated: `${base}/other/showdown/25.gif`,
      backAnimated: `${base}/other/showdown/back/25.gif`,
    });
    expect(res.body.sprites.frontAnimated).toMatch(/\.gif$/);
  });

  it('a Gen 9 Pokémon without Showdown GIFs gets null animated fields, PNGs kept', async () => {
    const res = await (await api()).get('/api/pokemon/iron-leaves');
    expect(res.status).toBe(200);
    expect(res.body.sprites).toMatchObject({ frontAnimated: null, backAnimated: null });
    expect(res.body.sprites.front).toMatch(/\/1010\.png$/);
  });

  it('returns back fields null when upstream has no back sprite', async () => {
    const pikachu = readFixture<Record<string, unknown>>('pokemon/pikachu.json');
    server.use(
      http.get(`${POKEAPI}/pokemon/pikachu`, () =>
        HttpResponse.json({ ...pikachu, sprites: { front_default: 'https://x.test/25.png', back_default: null } }),
      ),
    );
    const res = await (await api()).get('/api/pokemon/pikachu');
    expect(res.body.sprites).toEqual({ front: 'https://x.test/25.png', back: null, frontAnimated: null, backAnimated: null });
  });

  it('returns all sprites null for a form without sprites (recorded fixture)', async () => {
    const res = await (await api()).get('/api/pokemon/koraidon-limited-build');
    expect(res.status).toBe(200);
    expect(res.body.sprites).toEqual({ front: null, back: null, frontAnimated: null, backAnimated: null });
    expect(res.body.evolution).toEqual([{ id: 1007, name: 'koraidon' }]); // species ≠ pokemon id
  });

  it('neighbors: none before #1; the last National Dex entry does not jump to the forms', async () => {
    const app = await api();
    expect((await app.get('/api/pokemon/1')).body.neighbors).toEqual({ prev: null, next: { id: 2, name: 'ivysaur' } });
    // Forms step through forms (koraidon-limited-build is #10264).
    const form = (await app.get('/api/pokemon/koraidon-limited-build')).body.neighbors;
    expect(form.prev.id).toBe(10263);
    expect(form.next.id).toBe(10265);
    // The name index is fetched once and shared with search.
    await app.get('/api/search?q=pika');
    expect(calls.get('/pokemon')).toBe(1);
  });

  it('includes every form as varieties (Venusaur, Mega, Gigantamax), the same list on each form', async () => {
    const app = await api();
    const all = [
      { id: 3, name: 'venusaur', label: 'Venusaur' },
      { id: 10033, name: 'venusaur-mega', label: 'Mega Venusaur' },
      { id: 10195, name: 'venusaur-gmax', label: 'Gigantamax Venusaur' },
    ];
    expect((await app.get('/api/pokemon/venusaur')).body.varieties).toEqual(all);
    const mega = await app.get('/api/pokemon/venusaur-mega');
    expect(mega.status).toBe(200);
    expect(mega.body.varieties).toEqual(all);
    expect((await app.get('/api/pokemon/ivysaur')).body.varieties).toEqual([{ id: 2, name: 'ivysaur', label: 'Ivysaur' }]);
  });

  it('flattens a branching chain (Eevee → 9 entries)', async () => {
    const res = await (await api()).get('/api/pokemon/eevee');
    expect(res.body.evolution).toHaveLength(9);
    expect(res.body.evolution[8]).toEqual({ id: 700, name: 'sylveon' });
  });

  it('is case-insensitive and shares one cache entry between name and id', async () => {
    const app = await api();
    const a = await app.get('/api/pokemon/Pikachu');
    const b = await app.get('/api/pokemon/PIKACHU');
    const c = await app.get('/api/pokemon/25');
    expect(a.status).toBe(200);
    expect(b.body).toEqual(a.body);
    expect(c.body).toEqual(a.body);
    expect(calls.get('/pokemon/pikachu')).toBe(1);
    expect(calls.get('/pokemon/25')).toBeUndefined();
    expect(calls.get('/pokemon-species/25')).toBe(1);
  });

  it('dedups concurrent requests: upstream /pokemon/pikachu is called once', async () => {
    // Slow upstream so both requests are in flight at the same time.
    const pikachu = readFixture<Record<string, unknown>>('pokemon/pikachu.json');
    server.use(
      http.get(`${POKEAPI}/pokemon/pikachu`, async ({ request }) => {
        countCall(request.url);
        await delay(100);
        return HttpResponse.json(pikachu);
      }),
    );
    const app = await api();
    const [a, b] = await Promise.all([app.get('/api/pokemon/pikachu'), app.get('/api/pokemon/pikachu')]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(calls.get('/pokemon/pikachu')).toBe(1);
  });

  it('404 POKEMON_NOT_FOUND for an unknown name', async () => {
    const res = await (await api()).get('/api/pokemon/pikachuu');
    expectError(res, 404, 'POKEMON_NOT_FOUND');
    expect(res.body.error.message).toContain('pikachuu');
  });

  it.each(['pika_chu', '0', '007a!', 'pi%20ka', 'pika.chu', 'x'.repeat(65)])('400 INVALID_PARAMETER for %s', async (p) => {
    expectError(await (await api()).get(`/api/pokemon/${p}`), 400, 'INVALID_PARAMETER');
  });

  it('502 UPSTREAM_ERROR when upstream returns 500', async () => {
    server.use(http.get(`${POKEAPI}/pokemon/:x`, () => new HttpResponse(null, { status: 500 })));
    expectError(await (await api()).get('/api/pokemon/pikachu'), 502, 'UPSTREAM_ERROR');
  });

  it('502 when a later step (species) fails', async () => {
    server.use(http.get(`${POKEAPI}/pokemon-species/:id`, () => new HttpResponse(null, { status: 503 })));
    expectError(await (await api()).get('/api/pokemon/pikachu'), 502, 'UPSTREAM_ERROR');
  });

  it('504 UPSTREAM_TIMEOUT when upstream does not answer in time', async () => {
    server.use(
      http.get(`${POKEAPI}/pokemon/:x`, async () => {
        await delay(1000);
        return HttpResponse.json({});
      }),
    );
    // Injected 50 ms timeout: same code path as the 5 s production timeout.
    expectError(await (await api({ upstreamTimeoutMs: 50 })).get('/api/pokemon/pikachu'), 504, 'UPSTREAM_TIMEOUT');
  });

  it('does not cache failures', async () => {
    server.use(http.get(`${POKEAPI}/pokemon/:x`, () => new HttpResponse(null, { status: 500 }), { once: true }));
    const app = await api();
    expect((await app.get('/api/pokemon/pikachu')).status).toBe(502);
    expect((await app.get('/api/pokemon/pikachu')).status).toBe(200);
  });
});

/** Serve fixtures slowly and record the peak number of simultaneous /pokemon/:x calls. */
function trackConcurrency() {
  const stats = { inFlight: 0, peak: 0 };
  server.use(
    http.get(`${POKEAPI}/pokemon/:idOrName`, async ({ request, params }) => {
      countCall(request.url);
      stats.inFlight++;
      stats.peak = Math.max(stats.peak, stats.inFlight);
      await delay(20);
      stats.inFlight--;
      const key = String(params.idOrName);
      try {
        const name = /^\d+$/.test(key) ? NAMES_BY_ID[Number(key)] : key;
        return HttpResponse.json(readFixture<Record<string, unknown>>(`pokemon/${name}.json`));
      } catch {
        return new HttpResponse(null, { status: 404 });
      }
    }),
  );
  return stats;
}
const NAMES_BY_ID: Record<number, string> = Object.fromEntries(
  readFixture<{ results: { name: string; url: string }[] }>('list-0-20.json').results.map((r) => [
    Number(/\/(\d+)\/$/.exec(r.url)![1]),
    r.name,
  ]),
);

describe('GET /api/pokemon (list)', () => {
  it('returns 20 summaries with types and pagination', async () => {
    const res = await (await api()).get('/api/pokemon?limit=20&offset=0');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=60, s-maxage=3600');
    expect(res.body.data).toHaveLength(20);
    expect(res.body.data[0]).toEqual({
      id: 1,
      name: 'bulbasaur',
      types: ['grass', 'poison'],
      image: '/api/images/pokemon/1?w=200',
    });
    expect(res.body.data.map((p: { id: number }) => p.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    const total = readFixture<{ count: number }>('list-0-20.json').count;
    expect(res.body.pagination).toEqual({ limit: 20, offset: 0, total, nextOffset: 20, prevOffset: null });
  });

  it('uses defaults limit=20, offset=0', async () => {
    const res = await (await api()).get('/api/pokemon');
    expect(res.status).toBe(200);
    expect(res.body.pagination).toMatchObject({ limit: 20, offset: 0 });
  });

  it('fans out with at most 5 parallel upstream calls', async () => {
    const stats = trackConcurrency();
    const res = await (await api()).get('/api/pokemon?limit=20&offset=0');
    expect(res.status).toBe(200);
    expect(stats.peak).toBe(5); // parallel, but capped
  });

  it('reuses the raw pokemon cache shared with detail', async () => {
    const app = await api();
    await app.get('/api/pokemon?limit=20&offset=0');
    await app.get('/api/pokemon/bulbasaur');
    await app.get('/api/pokemon/1');
    expect(calls.get('/pokemon/bulbasaur')).toBe(1);
    expect(calls.get('/pokemon/1')).toBeUndefined();
  });

  it('caches the list page (1 upstream call for two requests)', async () => {
    const app = await api();
    await app.get('/api/pokemon');
    await app.get('/api/pokemon?limit=20&offset=0');
    expect(calls.get('/pokemon')).toBe(1);
  });

  it.each([
    // [offset, limit, total, nextOffset, prevOffset]
    [10, 20, 25, null, 0], // past the end; prevOffset clamped to 0, never negative
    [20, 20, 45, 40, 0],
    [40, 20, 45, null, 20],
    [40, 5, 45, null, 35],
  ])('offset=%i limit=%i total=%i → next %s, prev %s', async (offset, limit, total, nextOffset, prevOffset) => {
    server.use(
      http.get(`${POKEAPI}/pokemon`, () =>
        HttpResponse.json({ count: total, results: [{ name: 'pikachu', url: `${POKEAPI}/pokemon/25/` }] }),
      ),
    );
    const res = await (await api()).get(`/api/pokemon?limit=${limit}&offset=${offset}`);
    expect(res.body.pagination).toEqual({ limit, offset, total, nextOffset, prevOffset });
  });

  it('502 (not 404) when upstream lists a Pokémon it then cannot return', async () => {
    server.use(
      http.get(`${POKEAPI}/pokemon`, () =>
        HttpResponse.json({ count: 2, results: [{ name: 'pikachu', url: `${POKEAPI}/pokemon/25/` }, { name: 'ghost', url: `${POKEAPI}/pokemon/99998/` }] }),
      ),
    );
    expectError(await (await api()).get('/api/pokemon'), 502, 'UPSTREAM_ERROR');
  });

  it('returns an empty page past the last Pokémon', async () => {
    server.use(http.get(`${POKEAPI}/pokemon`, () => HttpResponse.json({ count: 1350, results: [] })));
    const res = await (await api()).get('/api/pokemon?offset=5000');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [],
      pagination: { limit: 20, offset: 5000, total: 1350, nextOffset: null, prevOffset: 4980 },
    });
  });

  it.each(['limit=0', 'limit=51', 'offset=-1', 'limit=abc', 'limit=1.5', 'limit=1e1', 'limit=', 'offset=0x10'])(
    '400 INVALID_PARAMETER for %s',
    async (q) => {
      expectError(await (await api()).get(`/api/pokemon?${q}`), 400, 'INVALID_PARAMETER');
    },
  );

  it('502 when upstream list fails, 504 on timeout', async () => {
    server.use(http.get(`${POKEAPI}/pokemon`, () => new HttpResponse(null, { status: 500 })));
    expectError(await (await api()).get('/api/pokemon'), 502, 'UPSTREAM_ERROR');
    server.use(
      http.get(`${POKEAPI}/pokemon`, async () => {
        await delay(1000);
        return HttpResponse.json({});
      }),
    );
    expectError(await (await api({ upstreamTimeoutMs: 50 })).get('/api/pokemon'), 504, 'UPSTREAM_TIMEOUT');
  });
});

describe('GET /api/pokemon/batch', () => {
  it('returns summaries in request order, duplicates removed', async () => {
    const res = await (await api()).get('/api/pokemon/batch?ids=7,1,4,1');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=300, s-maxage=86400');
    expect(res.body).toEqual({
      data: [
        { id: 7, name: 'squirtle', types: ['water'], image: '/api/images/pokemon/7?w=200' },
        { id: 1, name: 'bulbasaur', types: ['grass', 'poison'], image: '/api/images/pokemon/1?w=200' },
        { id: 4, name: 'charmander', types: ['fire'], image: '/api/images/pokemon/4?w=200' },
      ],
      notFound: [],
    });
    expect(calls.get('/pokemon/1')).toBe(1); // deduped
  });

  it('is not treated as a Pokémon name', async () => {
    const res = await (await api()).get('/api/pokemon/batch?ids=25');
    expect(res.body.data[0].name).toBe('pikachu');
    expect(calls.get('/pokemon/batch')).toBeUndefined();
  });

  it('puts unknown ids in notFound without failing (200)', async () => {
    const res = await (await api()).get('/api/pokemon/batch?ids=1,99999');
    expect(res.status).toBe(200);
    expect(res.body.data.map((p: { id: number }) => p.id)).toEqual([1]);
    expect(res.body.notFound).toEqual([99999]);
  });

  it('shares the cache with detail', async () => {
    const app = await api();
    await app.get('/api/pokemon/batch?ids=25');
    await app.get('/api/pokemon/25');
    expect(calls.get('/pokemon/25')).toBe(1);
  });

  it('fans out with at most 5 parallel upstream calls', async () => {
    const stats = trackConcurrency();
    const res = await (await api()).get('/api/pokemon/batch?ids=1,2,3,4,5,6');
    expect(res.status).toBe(200);
    expect(stats.peak).toBe(5);
  });

  it('fails the whole request on other upstream errors (502 / 504)', async () => {
    server.use(http.get(`${POKEAPI}/pokemon/4`, () => new HttpResponse(null, { status: 503 })));
    expectError(await (await api()).get('/api/pokemon/batch?ids=1,4'), 502, 'UPSTREAM_ERROR');
    server.use(
      http.get(`${POKEAPI}/pokemon/4`, async () => {
        await delay(1000);
        return HttpResponse.json({});
      }),
    );
    expectError(await (await api({ upstreamTimeoutMs: 50 })).get('/api/pokemon/batch?ids=1,4'), 504, 'UPSTREAM_TIMEOUT');
  });

  it('accepts 7 ids that dedupe to 6', async () => {
    const res = await (await api()).get('/api/pokemon/batch?ids=1,2,3,4,5,6,1');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(6);
  });

  it.each([
    ['empty ids', 'ids='],
    ['missing ids', ''],
    ['7 unique ids', 'ids=1,2,3,4,5,6,7'],
    ['non-integer', 'ids=1,abc'],
    ['empty segment', 'ids=1,,2'],
    ['zero', 'ids=0'],
    ['negative', 'ids=-1'],
  ])('400 INVALID_PARAMETER for %s', async (_label, q) => {
    expectError(await (await api()).get(`/api/pokemon/batch?${q}`), 400, 'INVALID_PARAMETER');
  });
});

describe('GET /api/search', () => {
  it('returns prefix matches first; query is trimmed and lowercased', async () => {
    const res = await (await api()).get('/api/search?q=%20Pika%20&limit=10');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=60, s-maxage=3600');
    expect(res.body.meta).toEqual({ query: 'pika', count: res.body.data.length });
    expect(res.body.data[0]).toEqual({ id: 25, name: 'pikachu', image: '/api/images/pokemon/25?w=96' });
    expect(res.body.data.every((r: { name: string }) => r.name.includes('pika'))).toBe(true);
  });

  it('ranks prefix before substring matches, upstream order within each group', async () => {
    const res = await (await api()).get('/api/search?q=char&limit=20');
    const names: string[] = res.body.data.map((r: { name: string }) => r.name);
    const firstSubstring = names.findIndex((n) => !n.startsWith('char'));
    expect(names.slice(0, 3)).toEqual(['charmander', 'charmeleon', 'charizard']);
    expect(firstSubstring).toBeGreaterThan(0);
    expect(names.slice(firstSubstring).every((n) => !n.startsWith('char') && n.includes('char'))).toBe(true);
  });

  it('respects limit (default 10) and count = number returned', async () => {
    const app = await api();
    const def = await app.get('/api/search?q=ra');
    expect(def.body.data).toHaveLength(10);
    expect(def.body.meta.count).toBe(10);
    const three = await app.get('/api/search?q=ra&limit=3');
    expect(three.body.meta.count).toBe(3);
  });

  it('loads the name index once (cached)', async () => {
    const app = await api();
    await app.get('/api/search?q=bulba');
    await app.get('/api/search?q=char');
    expect(calls.get('/pokemon')).toBe(1);
  });

  it('returns an empty list when nothing matches', async () => {
    const res = await (await api()).get('/api/search?q=zzzzzz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: [], meta: { query: 'zzzzzz', count: 0 } });
  });

  it.each(['q=a', 'q=%20a%20', 'q=', '', 'q=pika&limit=21', 'q=pika&limit=0'])('400 INVALID_PARAMETER for "%s"', async (q) => {
    expectError(await (await api()).get(`/api/search?${q}`), 400, 'INVALID_PARAMETER');
  });

  it('502 when the name index cannot be loaded', async () => {
    server.use(http.get(`${POKEAPI}/pokemon`, () => HttpResponse.error()));
    expectError(await (await api()).get('/api/search?q=pika'), 502, 'UPSTREAM_ERROR');
  });
});
