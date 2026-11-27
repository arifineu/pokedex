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
    expect([...calls.keys()]).toEqual(['/pokemon/pikachu', '/pokemon-species/25', '/evolution-chain/10']);
  });

  it('returns sprites { front, back } as absolute PNG URLs', async () => {
    const res = await (await api()).get('/api/pokemon/25');
    expect(res.body.sprites).toEqual({
      front: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png',
      back: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/back/25.png',
    });
  });

  it('returns back: null when upstream has no back sprite', async () => {
    const pikachu = readFixture<Record<string, unknown>>('pokemon/pikachu.json');
    server.use(
      http.get(`${POKEAPI}/pokemon/pikachu`, () =>
        HttpResponse.json({ ...pikachu, sprites: { front_default: 'https://x.test/25.png', back_default: null } }),
      ),
    );
    const res = await (await api()).get('/api/pokemon/pikachu');
    expect(res.body.sprites).toEqual({ front: 'https://x.test/25.png', back: null });
  });

  it('returns both sprites null for a form without sprites (recorded fixture)', async () => {
    const res = await (await api()).get('/api/pokemon/koraidon-limited-build');
    expect(res.status).toBe(200);
    expect(res.body.sprites).toEqual({ front: null, back: null });
    expect(res.body.evolution).toEqual([{ id: 1007, name: 'koraidon' }]); // species ≠ pokemon id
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
