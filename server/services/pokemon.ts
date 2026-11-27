import type { PokemonDetail } from '../../shared/types.js';
import { ApiError } from '../api/errors.js';
import { createCache, DAY, HOUR } from './cache.js';
import {
  idFromUrl,
  slimPokemon,
  slimSpecies,
  toDetail,
  type RawEvolutionChain,
  type RawPokemon,
  type RawSpecies,
} from './transform.js';
import type { Upstream } from './upstream.js';

export type PokemonService = ReturnType<typeof createPokemonService>;

export function createPokemonService(upstream: Upstream) {
  // Separate caches, each with its own TTL.
  const pokemonCache = createCache<RawPokemon>({ max: 2000, ttl: HOUR }); // keyed by id
  const nameToId = createCache<number>({ max: 5000, ttl: HOUR }); // alias: name → id
  const speciesCache = createCache<RawSpecies>({ max: 2000, ttl: DAY });
  const chainCache = createCache<RawEvolutionChain>({ max: 1000, ttl: DAY });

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

  return {
    /** Exposed for list/batch (batch 4), which share the same raw cache. */
    getPokemon,

    async detail(idOrName: string | number): Promise<PokemonDetail> {
      // Each step needs the previous response, so these run in sequence.
      const pokemon = await getPokemon(idOrName);
      const species = await getSpecies(pokemon.species.url);
      const chain = await getChain(species.evolution_chain.url);
      return toDetail(pokemon, species, chain);
    },
  };
}
