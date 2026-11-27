import { describe, expect, it } from 'vitest';
import { blockedRequests } from '../../tests/setup';

describe('test network guard', () => {
  it('never lets a request reach a real host', async () => {
    const res = await fetch('https://pokeapi.co/api/v2/type/1').catch(() => null);
    // Either rejected or answered by msw itself; never the real API.
    expect(res?.ok ?? false).toBe(false);
    expect(res?.headers.get('x-pokeapi-hash') ?? null).toBeNull();
    expect(blockedRequests).toEqual(['https://pokeapi.co/api/v2/type/1']);
    blockedRequests.length = 0; // expected here; don't fail this test in afterEach
  });
});
