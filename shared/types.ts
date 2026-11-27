// Types shared by the BFF (/api/*) and the React app.
// Response DTOs are added with their endpoints (batches 3–5).

export type ErrorCode =
  | 'INVALID_PARAMETER'
  | 'POKEMON_NOT_FOUND'
  | 'UPSTREAM_ERROR'
  | 'UPSTREAM_TIMEOUT'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR';

/** Every API error response has this body. */
export interface ErrorBody {
  error: { code: ErrorCode; message: string };
}

/** Card shape used by list and batch. */
export interface PokemonSummary {
  id: number;
  name: string;
  types: string[];
  /** BFF WebP, w=200 */
  image: string;
}

export interface Pagination {
  limit: number;
  offset: number;
  /** Upstream `count`. */
  total: number;
  /** null past the end. */
  nextOffset: number | null;
  /** null at offset 0; never negative. */
  prevOffset: number | null;
}

/** GET /api/pokemon?limit&offset */
export interface PokemonListResponse {
  data: PokemonSummary[];
  pagination: Pagination;
}

/** GET /api/pokemon/batch?ids= */
export interface BatchResponse {
  data: PokemonSummary[];
  /** Requested ids that don't exist upstream. */
  notFound: number[];
}

export interface SearchResult {
  id: number;
  name: string;
  /** BFF WebP, w=96 */
  image: string;
}

/** GET /api/search?q&limit */
export interface SearchResponse {
  data: SearchResult[];
  meta: { query: string; count: number };
}

export interface Ability {
  name: string;
  hidden: boolean;
}

export interface Stat {
  name: string;
  value: number;
}

export interface EvolutionEntry {
  id: number;
  name: string;
}

/** GET /api/pokemon/:idOrName */
export interface PokemonDetail {
  id: number;
  name: string;
  types: string[];
  /** metres */
  height: number;
  /** kilograms */
  weight: number;
  description: string | null;
  genus: string | null;
  generation: string;
  abilities: Ability[];
  stats: Stat[];
  evolution: EvolutionEntry[];
  image: { url: string; width: number; height: number };
  /**
   * Additive field (not in the task contract): 96×96 pixel sprites for the
   * detail page's Front/Back toggle. Absolute GitHub PNG URLs, either may be null.
   */
  sprites: { front: string | null; back: string | null };
}
