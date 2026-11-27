import { afterAll, afterEach, beforeAll } from 'vitest';
import { calls } from './msw/handlers';
import { server } from './msw/server';

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

/** URLs a test tried to reach without a handler. Non-empty → that test fails. */
export const blockedRequests: string[] = [];

// Every test file runs with msw. A request to any host without a handler
// (the real PokéAPI/GitHub, or anything else) is cut off and fails the test.
// Only loopback passes: supertest talks to the app under test over 127.0.0.1.
beforeAll(() =>
  server.listen({
    // msw v3 renamed `onUnhandledRequest` to `onUnhandledFrame`.
    onUnhandledFrame({ frame, defaults }) {
      const url = frame.protocol === 'http' ? (frame.data as { request: Request }).request.url : frame.protocol;
      if (frame.protocol === 'http' && LOOPBACK.has(new URL(url).hostname)) return;
      // In v3 `defaults.error()` only logs and the request would still go out,
      // so error the frame explicitly and remember it.
      blockedRequests.push(url);
      defaults.error();
      frame.errorWith(new Error(`Blocked real network request: ${url}`));
    },
  }),
);
afterEach(() => {
  server.resetHandlers();
  calls.clear();
  if (blockedRequests.length > 0) {
    const urls = blockedRequests.splice(0).join(', ');
    throw new Error(`Test tried to reach the real network: ${urls}`);
  }
});
afterAll(() => server.close());
