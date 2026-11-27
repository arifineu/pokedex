import pLimit from 'p-limit';
import { imagePath } from '../../shared/images.js';
import type {
  BatchResponse,
  PokemonDetail,
  PokemonListResponse,
  PokemonSummary,
  SearchResponse,
} from '../../shared/types.js';
import { ApiError } from '../api/errors.js';
import { createCache, DAY, HOUR } from './cache.js';
import {
  findNeighbors,
  idFromUrl,
  rankByName,
  slimPokemon,
  slimSpecies,
  toDetail,
  toSummary,
  type RawEvolutionChain,
  type RawNamedList,
  type RawPokemon,
  type RawSpecies,
} from './transform.js';
import type { Upstream } from './upstream.js';

/** Max parallel upstream calls per fan-out (list types, batch). */
export const FAN_OUT_LIMIT = 5;

interface IndexEntry {
  id: number;
  name: string;
}

interface ListPage {
  count: number;
  results: IndexEntry[];
}

const toEntries = (list: RawNamedList): ListPage => ({
  count: list.count,
  results: list.results.map((r) => ({ id: idFromUrl(r.url), name: r.name })),
});

export type PokemonService = ReturnType<typeof createPokemonService>;

export function createPokemonService(upstream: Upstream) {
  // Separate caches, each with its own TTL.
  const pokemonCache = createCache<RawPokemon>({ max: 2000, ttl: HOUR }); // keyed by id
  const nameToId = createCache<number>({ max: 5000, ttl: HOUR }); // alias: name → id
  const speciesCache = createCache<RawSpecies>({ max: 2000, ttl: DAY });
  const chainCache = createCache<RawEvolutionChain>({ max: 1000, ttl: DAY });
  const listCache = createCache<ListPage>({ max: 500, ttl: HOUR });
  const indexCache = createCache<IndexEntry[]>({ max: 1, ttl: DAY });

  const loadPokemon = (key: string | number) => async () => {
    try {
      return slimPokemon(await upstream.fetchJson<RawPokemon>(`/pokemon/${key}`));
    } catch (err) {
      if (err instanceof ApiError && err.code === 'POKEMON_NOT_FOUND') {
        throw new ApiError(404, 'POKEMON_NOT_FOUND', `Pokémon '${key}' not found`);
      }
      throw err;
    }
  };

  /**
   * Raw (slimmed) /pokemon entry, cached by id. Names resolve through a small
   * alias cache, so "Pikachu", "pikachu" and "25" all share one entry.
   */
  async function getPokemon(idOrName: string | number): Promise<RawPokemon> {
    const key = String(idOrName).trim().toLowerCase();
    if (/^\d+$/.test(key)) return pokemonCache.getOrLoad(`id:${Number(key)}`, loadPokemon(Number(key)));

    const aliased = nameToId.get(key);
    if (aliased) {
      const id = await aliased;
      return pokemonCache.getOrLoad(`id:${id}`, loadPokemon(id));
    }

    // Unknown name: one in-flight upstream call per name (dedup), then store it by id.
    const pokemon = await pokemonCache.getOrLoad(`name:${key}`, loadPokemon(key));
    pokemonCache.delete(`name:${key}`);
    nameToId.set(key, pokemon.id);
    if (!pokemonCache.has(`id:${pokemon.id}`)) pokemonCache.set(`id:${pokemon.id}`, pokemon);
    return pokemon;
  }

  const getSpecies = (url: string) => {
    const id = idFromUrl(url);
    return speciesCache.getOrLoad(String(id), async () =>
      slimSpecies(await upstream.fetchJson<RawSpecies>(`/pokemon-species/${id}`)),
    );
  };

  const getChain = (url: string) => {
    const id = idFromUrl(url);
    return chainCache.getOrLoad(String(id), () => upstream.fetchJson<RawEvolutionChain>(`/evolution-chain/${id}`));
  };

  /**
   * All names + ids (~1,300), one upstream call per 24 h. Powers search
   * (PokéAPI has no search endpoint) and the detail page's prev/next.
   */
  const getIndex = () =>
    indexCache.getOrLoad(
      'all',
      async () => toEntries(await upstream.fetchJson<RawNamedList>('/pokemon?limit=100000&offset=0')).results,
    );

  return {
    async list({ limit, offset }: { limit: number; offset: number }): Promise<PokemonListResponse> {
      const page = await listCache.getOrLoad(`${limit}:${offset}`, async () =>
        toEntries(await upstream.fetchJson<RawNamedList>(`/pokemon?limit=${limit}&offset=${offset}`)),
      );
      // Types aren't in the list response: fetch each Pokémon (max 5 at a time).
      // Uses the same raw cache as detail and batch.
      const limiter = pLimit(FAN_OUT_LIMIT);
      const data = await Promise.all(
        page.results.map((r) =>
          limiter(async () => {
            try {
              return toSummary(await getPokemon(r.name));
            } catch (err) {
              // A name upstream just listed but can't serve is an upstream inconsistency,
              // not "this Pokémon doesn't exist": don't let it turn the page into a 404.
              if (err instanceof ApiError && err.code === 'POKEMON_NOT_FOUND') {
                throw new ApiError(502, 'UPSTREAM_ERROR', `Upstream listed '${r.name}' but could not return it`);
              }
              throw err;
            }
          }),
        ),
      );
      const next = offset + limit;
      return {
        data,
        pagination: {
          limit,
          offset,
          total: page.count,
          nextOffset: next < page.count ? next : null,
          prevOffset: offset > 0 ? Math.max(0, offset - limit) : null,
        },
      };
    },

    async batch(ids: number[]): Promise<BatchResponse> {
      const limiter = pLimit(FAN_OUT_LIMIT);
      const results = await Promise.all(
        ids.map((id) =>
          limiter(async (): Promise<PokemonSummary | number> => {
            try {
              return toSummary(await getPokemon(id));
            } catch (err) {
              // Unknown ids are reported, not fatal. Any other error (502/504) fails the request.
              if (err instanceof ApiError && err.code === 'POKEMON_NOT_FOUND') return id;
              throw err;
            }
          }),
        ),
      );
      return {
        data: results.filter((r): r is PokemonSummary => typeof r !== 'number'),
        notFound: results.filter((r): r is number => typeof r === 'number'),
      };
    },

    async search(query: string, limit: number): Promise<SearchResponse> {
      const index = await getIndex();
      const data = rankByName(index, query, limit).map((p) => ({ id: p.id, name: p.name, image: imagePath(p.id, 96) }));
      return { data, meta: { query, count: data.length } };
    },

    async detail(idOrName: string | number): Promise<PokemonDetail> {
      // pokemon → species → chain each need the previous response, so they run in sequence.
      const pokemon = await getPokemon(idOrName);
      // The name index (for prev/next) doesn't depend on species, so fetch it alongside.
      const [species, index] = await Promise.all([getSpecies(pokemon.species.url), getIndex()]);
      const chain = await getChain(species.evolution_chain.url);
      return toDetail(pokemon, species, chain, findNeighbors(index, pokemon.id));
    },
  };
}
