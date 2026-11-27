import { describe, expect, it, vi } from 'vitest';
import { createRouteLoader } from '../data/route-loader';

describe('createRouteLoader', () => {
  it('shares one in-flight load per key and caches the result', async () => {
    const loader = createRouteLoader();
    const run = vi.fn(async () => 'data');
    const [a, b] = await Promise.all([loader.load('/x', run), loader.load('/x', run)]);
    expect(a).toEqual({ status: 'ok', data: 'data' });
    expect(b).toBe(a);
    expect(run).toHaveBeenCalledTimes(1);
    expect(loader.peek('/x')).toEqual({ status: 'ok', data: 'data' });
  });

  it('turns failures into results (never rejects) and keeps them only briefly', async () => {
    let t = 0;
    const loader = createRouteLoader(() => t);
    const result = await loader.load('/x', () => Promise.reject({ status: 502, code: 'UPSTREAM_ERROR', message: 'down' }));
    expect(result).toEqual({ status: 'error', code: 'UPSTREAM_ERROR', message: 'down' });
    expect(loader.peek('/x')?.status).toBe('error'); // the page that loaded it can show it
    t = 6_000;
    expect(loader.peek('/x')).toBeUndefined(); // a later visit retries
  });

  it('maps not-found errors to a not-found result', async () => {
    const loader = createRouteLoader();
    const r = await loader.load('/x', () => Promise.reject({ status: 404, code: 'POKEMON_NOT_FOUND', message: '' }));
    expect(r).toEqual({ status: 'not-found' });
  });

  it('expires successful results after 5 minutes and supports invalidate', async () => {
    let t = 0;
    const loader = createRouteLoader(() => t);
    await loader.load('/x', async () => 1);
    t = 4 * 60_000;
    expect(loader.peek('/x')).toBeDefined();
    t = 6 * 60_000;
    expect(loader.peek('/x')).toBeUndefined();
    await loader.load('/y', async () => 2);
    loader.invalidate('/y');
    expect(loader.peek('/y')).toBeUndefined();
  });

  it('keeps at most 20 entries (oldest dropped)', async () => {
    const loader = createRouteLoader();
    for (let i = 0; i < 21; i++) await loader.load(`/p${i}`, async () => i);
    expect(loader.peek('/p0')).toBeUndefined();
    expect(loader.peek('/p20')).toBeDefined();
  });
});
