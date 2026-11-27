import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/errors';
import { createUpstream } from '../services/upstream';
import { POKEAPI } from '../../tests/msw/handlers';
import { server } from '../../tests/msw/server';

const upstream = (timeoutMs?: number) =>
  createUpstream({ baseUrl: POKEAPI, ...(timeoutMs !== undefined ? { timeoutMs } : {}) });

async function apiErrorOf(promise: Promise<unknown>): Promise<ApiError> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(ApiError);
  return err as ApiError;
}

describe('fetchJson', () => {
  it('resolves paths against the base URL and parses JSON', async () => {
    server.use(http.get(`${POKEAPI}/pokemon/25`, () => HttpResponse.json({ id: 25, name: 'pikachu' })));
    await expect(upstream().fetchJson('/pokemon/25')).resolves.toEqual({ id: 25, name: 'pikachu' });
  });

  it('accepts absolute URLs (e.g. species.url from a pokemon response)', async () => {
    server.use(http.get(`${POKEAPI}/pokemon-species/25/`, () => HttpResponse.json({ id: 25 })));
    await expect(upstream().fetchJson(`${POKEAPI}/pokemon-species/25/`)).resolves.toEqual({ id: 25 });
  });

  it('maps upstream 404 → 404 POKEMON_NOT_FOUND', async () => {
    server.use(http.get(`${POKEAPI}/pokemon/nope`, () => new HttpResponse('Not Found', { status: 404 })));
    const err = await apiErrorOf(upstream().fetchJson('/pokemon/nope'));
    expect([err.status, err.code]).toEqual([404, 'POKEMON_NOT_FOUND']);
  });

  it.each([500, 503, 429, 400])('maps upstream %i → 502 UPSTREAM_ERROR', async (status) => {
    server.use(http.get(`${POKEAPI}/pokemon/25`, () => new HttpResponse(null, { status })));
    const err = await apiErrorOf(upstream().fetchJson('/pokemon/25'));
    expect([err.status, err.code]).toEqual([502, 'UPSTREAM_ERROR']);
  });

  it('maps a network error → 502 UPSTREAM_ERROR', async () => {
    server.use(http.get(`${POKEAPI}/pokemon/25`, () => HttpResponse.error()));
    const err = await apiErrorOf(upstream().fetchJson('/pokemon/25'));
    expect([err.status, err.code]).toEqual([502, 'UPSTREAM_ERROR']);
  });

  it('maps invalid JSON → 502 UPSTREAM_ERROR', async () => {
    server.use(http.get(`${POKEAPI}/pokemon/25`, () => HttpResponse.text('<html>oops')));
    const err = await apiErrorOf(upstream().fetchJson('/pokemon/25'));
    expect([err.status, err.code]).toEqual([502, 'UPSTREAM_ERROR']);
  });

  it('maps no response within the timeout → 504 UPSTREAM_TIMEOUT', async () => {
    server.use(
      http.get(`${POKEAPI}/pokemon/25`, async () => {
        await delay(1000);
        return HttpResponse.json({});
      }),
    );
    // Injected 50 ms timeout: same code path as the 5 s default.
    const started = Date.now();
    const err = await apiErrorOf(upstream(50).fetchJson('/pokemon/25'));
    expect([err.status, err.code]).toEqual([504, 'UPSTREAM_TIMEOUT']);
    expect(Date.now() - started).toBeLessThan(900);
  });

  it('defaults to a 5 s timeout', async () => {
    server.use(http.get(`${POKEAPI}/pokemon/25`, () => HttpResponse.json({})));
    const spy = vi.spyOn(AbortSignal, 'timeout');
    try {
      await upstream().fetchJson('/pokemon/25');
      expect(spy).toHaveBeenCalledWith(5000);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('fetchBuffer', () => {
  it('returns the raw bytes', async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    server.use(http.get('https://example.test/a.png', () => new HttpResponse(bytes)));
    const buf = await upstream().fetchBuffer('https://example.test/a.png');
    expect([...buf]).toEqual([...bytes]);
  });

  it('uses the same 404 mapping', async () => {
    server.use(http.get('https://example.test/missing.png', () => new HttpResponse(null, { status: 404 })));
    const err = await apiErrorOf(upstream().fetchBuffer('https://example.test/missing.png'));
    expect(err.code).toBe('POKEMON_NOT_FOUND');
  });
});
