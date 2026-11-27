import { http, HttpResponse } from 'msw';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../app';
import { calls, POKEAPI } from '../../tests/msw/handlers';
import { server } from '../../tests/msw/server';

// Real Vite dev server in middleware mode (vite.ssrLoadModule), upstream mocked by msw.
let instance: App;
beforeAll(async () => {
  instance = await createApp({ dev: true, hmr: false, publicUrl: 'https://pokedex.test' });
});
afterAll(async () => {
  await instance?.close();
});

const get = (url: string) => request(instance.app).get(url);

function initialData(html: string): unknown {
  const match = /<script>window\.__INITIAL_DATA__=(.*?)<\/script>/s.exec(html);
  return match ? JSON.parse(match[1]!) : undefined;
}

const SSR_CACHE = 'public, s-maxage=300, stale-while-revalidate=600';

describe('SSR: /pokemon/:name', () => {
  it('renders pikachu on the server with data, head tags and payload', async () => {
    const res = await get('/pokemon/pikachu');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.headers['cache-control']).toBe(SSR_CACHE);
    expect(res.text).toContain('<div id="root" data-render-mode="ssr">');
    expect(res.text).toContain('pikachu');
    expect(res.text).toMatch(/<h1[^>]*>Pikachu<\/h1>/);

    expect(res.text).toContain('<title>Pikachu · Pokédex</title>');
    const ogImage = /<meta property="og:image" content="([^"]+)"/.exec(res.text)?.[1];
    expect(ogImage).toBe(
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png',
    );
    expect(ogImage).toMatch(/^https:\/\/.+\.png$/);
    for (const tag of [
      '<meta property="og:title" content="Pikachu · Pokédex" />',
      '<meta property="og:type" content="website" />',
      '<meta property="og:url" content="https://pokedex.test/pokemon/pikachu" />',
      '<meta property="og:image:width" content="475" />',
      '<meta property="og:image:height" content="475" />',
      '<meta name="twitter:card" content="summary_large_image" />',
    ]) {
      expect(res.text).toContain(tag);
    }
    expect(res.text).toMatch(/<meta name="description" content="When several of these POKéMON/);

    // LCP image: high priority, not lazy (HTML attribute names are case-insensitive).
    const hero = /<img[^>]*fetchpriority="high"[^>]*>/i.exec(res.text)?.[0];
    expect(hero).toBeDefined();
    expect(hero).not.toContain('loading=');

    expect(initialData(res.text)).toMatchObject({
      key: '/pokemon/pikachu',
      result: { status: 'ok', data: { id: 25, name: 'pikachu' } },
    });
  });

  it('SSR detail: back link to "/", Front sprite by default, team button, stats and evolution', async () => {
    const res = await get('/pokemon/pikachu');
    expect(res.text).toMatch(/<a[^>]*href="\/"[^>]*>.*?Back to Pokédex/);
    // Animated GIF only behind a no-preference media query; the <img> is the static PNG.
    expect(res.text).toMatch(
      /<source srcSet="https:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\/master\/sprites\/pokemon\/other\/showdown\/25\.gif" type="image\/gif" media="\(prefers-reduced-motion: no-preference\)"\/>/,
    );
    expect(res.text).toContain('src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png"');
    expect(res.text).toContain('alt="Pikachu, front sprite"');
    expect(res.text).toMatch(/aria-pressed="true"[^>]*>front</);
    expect(res.text).toContain('Add Pikachu to team');
    expect(res.text).toContain('Base stats');
    expect(res.text).toContain('href="/pokemon/raichu"');
    expect(res.text).toContain('aria-label="Previous and next Pokémon"');
    expect(res.text).toContain('href="/pokemon/arbok"');
  });

  it('SSR detail: "Style" section above "Evolution chain", with the form links', async () => {
    const res = await get('/pokemon/venusaur');
    expect(res.status).toBe(200);
    expect(res.text.indexOf('>Style</h2>')).toBeGreaterThan(-1);
    expect(res.text.indexOf('>Style</h2>')).toBeLessThan(res.text.indexOf('>Evolution chain</h2>'));
    expect(res.text).toContain('href="/pokemon/venusaur-mega"');
    expect(res.text).toContain('Mega Venusaur');
    // The form being viewed is in the list and marked current.
    expect(res.text).toMatch(/<a[^>]*href="\/pokemon\/venusaur"[^>]*aria-current="page"|<a[^>]*aria-current="page"[^>]*href="\/pokemon\/venusaur"/);
    const ivysaur = await get('/pokemon/ivysaur');
    expect(ivysaur.text).toContain('This Pokémon does not have different form.');
  });

  it('og:url uses the canonical lowercase name', async () => {
    const res = await get('/pokemon/Pikachu');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<meta property="og:url" content="https://pokedex.test/pokemon/pikachu" />');
  });

  it('returns a server-rendered 404 page with HTTP 404 for an unknown Pokémon', async () => {
    const res = await get('/pokemon/pikachuu');
    expect(res.status).toBe(404);
    expect(res.headers['cache-control']).toBe('public, max-age=0, s-maxage=60');
    expect(res.text).toContain('data-render-mode="ssr"');
    expect(res.text).toContain('Pokémon not found');
    expect(res.text).toContain('<title>Not found · Pokédex</title>');
    expect(initialData(res.text)).toMatchObject({ result: { status: 'not-found' } });
  });

  it('a malformed name is also a 404 page (not a crash)', async () => {
    const res = await get('/pokemon/pika_chu');
    expect(res.status).toBe(404);
  });

  it('renders an error page (502, never cached) when upstream fails', async () => {
    server.use(http.get(`${POKEAPI}/pokemon/:x`, () => new HttpResponse(null, { status: 500 })));
    const res = await get('/pokemon/mew');
    expect(res.status).toBe(502);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.text).toContain('data-render-mode="ssr"');
    expect(res.text).toContain('Try again');
    expect(initialData(res.text)).toMatchObject({ result: { status: 'error', code: 'UPSTREAM_ERROR' } });
  });
});

describe('SSR: /', () => {
  it('renders the first page of Pokémon', async () => {
    const res = await get('/');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe(SSR_CACHE);
    expect(res.text).toContain('<div id="root" data-render-mode="ssr">');
    expect(res.text).toContain('bulbasaur');
    expect(res.text).toContain('#001');
    expect(res.text).toContain('<title>Pokédex</title>');
    expect(initialData(res.text)).toMatchObject({ key: '/', result: { status: 'ok' } });
  });

  it('maps ?page=2 to offset 20', async () => {
    // Page 2 (#21–40) isn't in the fixtures: serve a page of known Pokémon for offset 20.
    server.use(
      http.get(`${POKEAPI}/pokemon`, ({ request }) =>
        new URL(request.url).searchParams.get('offset') === '20'
          ? HttpResponse.json({ count: 45, results: [{ name: 'pikachu', url: `${POKEAPI}/pokemon/25/` }] })
          : undefined,
      ),
    );
    const res = await get('/?page=2');
    expect(res.status).toBe(200);
    expect(initialData(res.text)).toMatchObject({
      key: '/?page=2',
      result: { data: { pagination: { offset: 20 } } },
    });
    expect(res.text).toContain('Pikachu');
    // Numbered pagination is in the SSR HTML: page 2 is current, page 3 is a real link.
    expect(res.text).toMatch(/<span aria-current="page"[^>]*><span class="sr-only">Page <\/span>2<\/span>/);
    expect(res.text).toContain('href="/?page=3"');
    expect(res.text).toContain('href="/"'); // page 1 = canonical "/"
    // Jump form works without JS: plain GET to "/" with a bounded number field.
    const form = /<form[^>]*>/.exec(res.text)?.[0] ?? '';
    expect(form).toContain('method="get"');
    expect(form).toContain('action="/"');
    const input = /<input[^>]*name="page"[^>]*>/.exec(res.text)?.[0] ?? '';
    for (const attr of ['type="number"', 'min="1"', 'max="3"', 'value="2"']) expect(input).toContain(attr);
  });

  it('a page past the end renders an empty state linking to the last page (not a crash)', async () => {
    server.use(http.get(`${POKEAPI}/pokemon`, () => HttpResponse.json({ count: 45, results: [] })));
    const res = await get('/?page=99');
    expect(res.status).toBe(200);
    expect(res.text).toContain('This page doesn’t exist');
    expect(res.text).toContain('href="/?page=3"');
  });

  it('home images use srcset/sizes (bigger images) and the poking-out card', async () => {
    const res = await get('/');
    const img = /<img[^>]*alt="Bulbasaur"[^>]*>/.exec(res.text)?.[0] ?? '';
    expect(img).toContain('srcSet="/api/images/pokemon/1?w=200 200w, /api/images/pokemon/1?w=475 475w"');
    expect(img).toContain('sizes="(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 45vw"');
    expect(img).toContain('width="200"');
    expect(img).toContain('loading="lazy"');
    expect(res.text).toContain('motion-safe:fade-in-up');
  });

  it.each(['banana', '0', '-3', '1.5'])('falls back to page 1 for ?page=%s', async (page) => {
    const res = await get(`/?page=${page}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('bulbasaur');
  });
});

describe('CSR: /search and /team', () => {
  it('/search?q=pika is an empty shell: no results, no payload, no upstream calls', async () => {
    const res = await get('/search?q=pika');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe(SSR_CACHE);
    expect(res.text).toContain('<div id="root" data-render-mode="csr"></div>');
    expect(res.text).not.toContain('pikachu');
    expect(res.text).not.toContain('__INITIAL_DATA__');
    expect(calls.size).toBe(0);
  });

  it('/team is the CSR shell with a generic title', async () => {
    const res = await get('/team');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<div id="root" data-render-mode="csr"></div>');
    expect(res.text).toContain('<title>Pokédex</title>');
  });
});

describe('unknown pages', () => {
  it('render the SSR 404 page with HTTP 404', async () => {
    const res = await get('/does/not/exist');
    expect(res.status).toBe(404);
    expect(res.text).toContain('data-render-mode="ssr"');
  });
});
