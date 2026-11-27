import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { http, HttpResponse, type RequestHandler } from 'msw';

export const POKEAPI = 'https://pokeapi.co/api/v2';
export const ARTWORK =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

// String paths (not `new URL`): under jsdom the global URL is jsdom's, which node:fs rejects.
export const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../fixtures');
export const readFixture = <T = unknown>(path: string): T =>
  JSON.parse(readFileSync(join(FIXTURES, path), 'utf-8')) as T;

// pokemon/<name>.json, served by name and by id.
const pokemonByKey = new Map<string, unknown>();
for (const file of readdirSync(join(FIXTURES, 'pokemon'))) {
  const data = readFixture<{ id: number; name: string }>(`pokemon/${file}`);
  pokemonByKey.set(data.name, data);
  pokemonByKey.set(String(data.id), data);
}

/** Upstream request counter keyed by path, e.g. calls.get('/pokemon/pikachu'). Reset after each test. */
export const calls = new Map<string, number>();
export const countCall = (url: string) => {
  const path = new URL(url).pathname.replace('/api/v2', '');
  calls.set(path, (calls.get(path) ?? 0) + 1);
};

/** 64×48 PNG served as official artwork for every known id. */
export const artworkPng = readFileSync(join(FIXTURES, 'artwork.png'));

const notFound = () => new HttpResponse('Not Found', { status: 404 });

function fixture(path: string) {
  try {
    return HttpResponse.json(readFixture<Record<string, unknown>>(path));
  } catch {
    return notFound();
  }
}

export const handlers: RequestHandler[] = [
  http.get(`${POKEAPI}/pokemon`, ({ request }) => {
    countCall(request.url);
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get('limit') ?? 20);
    const offset = Number(url.searchParams.get('offset') ?? 0);
    if (limit === 100000) return fixture('name-index.json');
    if (limit === 20 && offset === 0) return fixture('list-0-20.json');
    // Other pages: slice the recorded name index (same shape as upstream).
    const index = readFixture<{ count: number; results: unknown[] }>('name-index.json');
    return HttpResponse.json({ count: index.count, results: index.results.slice(offset, offset + limit) });
  }),

  http.get(`${POKEAPI}/pokemon/:idOrName`, ({ request, params }) => {
    countCall(request.url);
    const data = pokemonByKey.get(String(params.idOrName));
    return data ? HttpResponse.json(data as Record<string, unknown>) : notFound();
  }),

  http.get(`${POKEAPI}/pokemon-species/:id`, ({ request, params }) => {
    countCall(request.url);
    return fixture(`species/${String(params.id)}.json`);
  }),

  http.get(`${ARTWORK}/:file`, ({ request, params }) => {
    countCall(request.url);
    const id = String(params.file).replace(/\.png$/, '');
    if (!pokemonByKey.has(id)) return notFound();
    return new HttpResponse(artworkPng, { headers: { 'Content-Type': 'image/png' } });
  }),

  http.get(`${POKEAPI}/evolution-chain/:id`, ({ request, params }) => {
    countCall(request.url);
    return fixture(`evolution-chain/${String(params.id)}.json`);
  }),
];
