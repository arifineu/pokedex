import { describe, expect, it, vi } from 'vitest';
import { createCache } from '../services/cache';

describe('createCache', () => {
  it('shares one in-flight load between concurrent callers', async () => {
    const cache = createCache<number>({ max: 10, ttl: 1000 });
    let resolve!: (v: number) => void;
    const loader = vi.fn(() => new Promise<number>((r) => (resolve = r)));
    const a = cache.getOrLoad('k', loader);
    const b = cache.getOrLoad('k', loader);
    expect(a).toBe(b); // same promise
    resolve(42);
    await expect(Promise.all([a, b])).resolves.toEqual([42, 42]);
    await cache.getOrLoad('k', loader);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('does not cache failures', async () => {
    const cache = createCache<number>({ max: 10, ttl: 1000 });
    const loader = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(7);
    await expect(cache.getOrLoad('k', loader)).rejects.toThrow('boom');
    expect(cache.has('k')).toBe(false);
    await expect(cache.getOrLoad('k', loader)).resolves.toBe(7);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('concurrent callers of a failing load all see the error, then the next call retries', async () => {
    const cache = createCache<number>({ max: 10 });
    const loader = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(1);
    const results = await Promise.allSettled([cache.getOrLoad('k', loader), cache.getOrLoad('k', loader)]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(loader).toHaveBeenCalledTimes(1);
    await expect(cache.getOrLoad('k', loader)).resolves.toBe(1);
  });

  it('a late failure does not evict a newer entry for the same key', async () => {
    const cache = createCache<number>({ max: 10 });
    let reject!: (e: Error) => void;
    const first = cache.getOrLoad('k', () => new Promise<number>((_, r) => (reject = r)));
    cache.set('k', 5); // replaced while the first load is still pending
    reject(new Error('late'));
    await expect(first).rejects.toThrow('late');
    await expect(cache.get('k')).resolves.toBe(5);
  });

  it('expires entries after the TTL (per-call TTL overrides the default)', async () => {
    const cache = createCache<number>({ max: 10, ttl: 10_000 });
    const loader = vi.fn().mockResolvedValue(1);
    await cache.getOrLoad('k', loader, 20);
    await cache.getOrLoad('k', loader, 20);
    expect(loader).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 40));
    await cache.getOrLoad('k', loader, 20);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('evicts least-recently-used entries past `max`', async () => {
    const cache = createCache<number>({ max: 2 });
    await cache.getOrLoad('a', async () => 1);
    await cache.getOrLoad('b', async () => 2);
    await cache.getOrLoad('a', async () => 1); // touch a
    await cache.getOrLoad('c', async () => 3);
    expect([cache.has('a'), cache.has('b'), cache.has('c')]).toEqual([true, false, true]);
  });

  it('bounds total size by bytes when sizeOf is given', async () => {
    const cache = createCache<Buffer>({ max: 100, maxSize: 100, sizeOf: (b) => b.byteLength });
    await cache.getOrLoad('a', async () => Buffer.alloc(60));
    await cache.getOrLoad('b', async () => Buffer.alloc(60));
    await Promise.resolve(); // let the size re-store run
    expect(cache.has('b')).toBe(true);
    expect(cache.has('a')).toBe(false);
  });
});
