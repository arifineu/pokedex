import type { ApiClient } from '../src/api/types.js';
import { batchQuery, idOrNameParam, listQuery, parse, searchQuery } from './api/validate.js';
import type { PokemonService } from './services/pokemon.js';

/**
 * In-process ApiClient for SSR: calls the services directly (no HTTP to self),
 * with the same validation as the HTTP routes, so it returns the same DTOs and
 * throws the same ApiError codes as /api/*.
 */
export function createInProcessApi(pokemon: PokemonService): ApiClient {
  return {
    list: (params) => pokemon.list(parse(listQuery, { limit: String(params.limit), offset: String(params.offset) })),
    detail: (idOrName) => pokemon.detail(parse(idOrNameParam, idOrName)),
    batch: (ids) => pokemon.batch(parse(batchQuery, { ids: ids.join(',') }).ids),
    search: (query, limit = 10) => {
      const parsed = parse(searchQuery, { q: query, limit: String(limit) });
      return pokemon.search(parsed.q, parsed.limit);
    },
  };
}
