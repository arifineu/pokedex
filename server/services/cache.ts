import { LRUCache } from 'lru-cache';

export interface CacheOptions<V> {
  /** Max number of entries. */
  max: number;
  /** Default TTL in ms. Omit for no expiry (pure LRU). */
  ttl?: number;
  /** Bound the cache by total size (e.g. bytes) instead of only by count. */
  maxSize?: number;
  sizeOf?: (value: V) => number;
}

export interface Cache<V> {
  /**
   * Return the cached value for `key`, or run `loader` once and cache it.
   * The *Promise* is stored immediately, so concurrent callers for the same key
   * share one in-flight load. A rejected load is evicted (failures aren't cached).
   */
  getOrLoad(key: string, loader: () => Promise<V>, ttl?: number): Promise<V>;
  /** The cached promise, if any (never loads). */
  get(key: string): Promise<V> | undefined;
  set(key: string, value: V, ttl?: number): void;
  has(key: string): boolean;
  delete(key: string): void;
  clear(): void;
  readonly size: number;
}

export function createCache<V>({ max, ttl, maxSize, sizeOf }: CacheOptions<V>): Cache<V> {
  const lru = new LRUCache<string, Promise<V>>({
    max,
    ...(ttl !== undefined ? { ttl } : {}),
    ...(maxSize !== undefined ? { maxSize } : {}),
  });

  // With a size bound, the real size is only known once the promise settles:
  // a pending entry counts as 1 and is re-stored with its real size afterwards.
  const sizeOpts = (value?: V) =>
    maxSize !== undefined ? { size: value !== undefined && sizeOf ? Math.max(1, sizeOf(value)) : 1 } : {};

  function store(key: string, promise: Promise<V>, entryTtl: number | undefined, value?: V) {
    lru.set(key, promise, { ...(entryTtl !== undefined ? { ttl: entryTtl } : {}), ...sizeOpts(value) });
  }

  return {
    getOrLoad(key, loader, entryTtl = ttl) {
      const cached = lru.get(key);
      if (cached) return cached;

      const promise = loader();
      store(key, promise, entryTtl);

      promise.then(
        (value) => {
          // lru-cache ignores a size change when the stored value is the same object,
          // so re-store as a new (already resolved) promise with the real size.
          if (maxSize !== undefined && sizeOf && lru.peek(key) === promise) {
            const remaining = lru.getRemainingTTL(key);
            const keepTtl = Number.isFinite(remaining) && remaining > 0 ? remaining : entryTtl;
            store(key, Promise.resolve(value), keepTtl, value);
          }
        },
        () => {
          // Don't cache failures, but only evict our own promise (not a newer one).
          if (lru.peek(key) === promise) lru.delete(key);
        },
      );
      return promise;
    },
    get: (key) => lru.get(key),
    set(key, value, entryTtl = ttl) {
      store(key, Promise.resolve(value), entryTtl, value);
    },
    has: (key) => lru.has(key),
    delete: (key) => void lru.delete(key),
    clear: () => lru.clear(),
    get size() {
      return lru.size;
    },
  };
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
