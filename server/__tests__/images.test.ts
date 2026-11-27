import { delay, http, HttpResponse } from 'msw';
import sharp from 'sharp';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type AppOptions } from '../app';
import { ARTWORK, artworkPng, calls, countCall } from '../../tests/msw/handlers';
import { server } from '../../tests/msw/server';

let current: Awaited<ReturnType<typeof createApp>> | undefined;
async function api(options: AppOptions = {}) {
  current = await createApp({ dev: false, ssr: false, ...options });
  return request(current.app);
}
afterEach(async () => {
  await current?.close();
  current = undefined;
});

const ARTWORK_PATH = '/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';
/** GET that always collects the raw body as a Buffer (WebP or JSON error). */
const get = (app: ReturnType<typeof request>, url: string) =>
  app.get(url).buffer(true).parse((res, cb) => {
    const chunks: Buffer[] = [];
    res.on('data', (c: Buffer) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  });

const expectError = (res: request.Response, status: number, code: string) => {
  expect(res.status).toBe(status);
  expect(res.headers['cache-control']).toBe('no-store');
  expect(JSON.parse((res.body as Buffer).toString())).toEqual({ error: { code, message: expect.any(String) } });
};

describe('GET /api/images/pokemon/:id', () => {
  it.each([96, 200, 475])('returns a %ipx square WebP with an immutable cache header', async (w) => {
    const res = await get(await api(), `/api/images/pokemon/25?w=${w}`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/webp');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(res.headers['content-encoding']).toBeUndefined(); // images are never gzipped
    const meta = await sharp(res.body as Buffer).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: w, height: w, hasAlpha: true });
  });

  it('defaults to w=200', async () => {
    const res = await get(await api(), '/api/images/pokemon/25');
    expect((await sharp(res.body as Buffer).metadata()).width).toBe(200);
  });

  it("letterboxes non-square artwork with transparency (fit: 'contain')", async () => {
    const res = await get(await api(), '/api/images/pokemon/25?w=200');
    // Source is 64×48 → scaled to 200×150, centred: the top rows are transparent padding.
    const { data, info } = await sharp(res.body as Buffer).raw().toBuffer({ resolveWithObject: true });
    const alphaAt = (x: number, y: number) => data[(y * info.width + x) * info.channels + 3];
    expect(alphaAt(100, 2)).toBe(0); // padding
    expect(alphaAt(100, 100)).toBe(255); // artwork
  });

  it('downloads the source PNG once for all three widths, even concurrently', async () => {
    const app = await api();
    const results = await Promise.all([96, 200, 475, 200].map((w) => get(app, `/api/images/pokemon/25?w=${w}`)));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(calls.get(`${ARTWORK_PATH}/25.png`)).toBe(1);
  });

  it('serves repeat requests from the output cache', async () => {
    const app = await api();
    const a = await get(app, '/api/images/pokemon/25?w=96');
    const b = await get(app, '/api/images/pokemon/25?w=96');
    expect(Buffer.compare(a.body as Buffer, b.body as Buffer)).toBe(0);
    expect(calls.get(`${ARTWORK_PATH}/25.png`)).toBe(1);
  });

  it('404 POKEMON_NOT_FOUND when GitHub has no artwork', async () => {
    expectError(await get(await api(), '/api/images/pokemon/99999?w=200'), 404, 'POKEMON_NOT_FOUND');
  });

  it.each([
    '/api/images/pokemon/25?w=300',
    '/api/images/pokemon/25?w=abc',
    '/api/images/pokemon/25?w=',
    '/api/images/pokemon/abc?w=200',
    '/api/images/pokemon/0?w=200',
    '/api/images/pokemon/-1?w=200',
  ])('400 INVALID_PARAMETER (JSON) for %s', async (url) => {
    const res = await get(await api(), url);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expectError(res, 400, 'INVALID_PARAMETER');
  });

  it('502 when GitHub fails, and the failure is not cached', async () => {
    server.use(http.get(`${ARTWORK}/:file`, () => new HttpResponse(null, { status: 500 }), { once: true }));
    const app = await api();
    expectError(await get(app, '/api/images/pokemon/25?w=200'), 502, 'UPSTREAM_ERROR');
    expect((await get(app, '/api/images/pokemon/25?w=200')).status).toBe(200);
  });

  it('502 when the upstream bytes are not an image', async () => {
    server.use(http.get(`${ARTWORK}/:file`, () => new HttpResponse('not a png')));
    expectError(await get(await api(), '/api/images/pokemon/25?w=200'), 502, 'UPSTREAM_ERROR');
  });

  it('504 when GitHub does not answer in time', async () => {
    server.use(
      http.get(`${ARTWORK}/:file`, async ({ request }) => {
        countCall(request.url);
        await delay(1000);
        return new HttpResponse(artworkPng);
      }),
    );
    expectError(await get(await api({ upstreamTimeoutMs: 50 }), '/api/images/pokemon/25?w=200'), 504, 'UPSTREAM_TIMEOUT');
  });
});
