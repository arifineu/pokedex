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

/** A Pokémon reference (id + canonical name). */
export type PokemonRef = EvolutionEntry;

/** Another form ("variety") of the same species, e.g. Mega Venusaur. */
export interface PokemonVariety {
  id: number;
  /** Canonical name, for the link: "venusaur-mega". */
  name: string;
  /** Readable label: "Mega Venusaur". */
  label: string;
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
  /** Additive field (not in the task contract): powers the detail page's Front/Back toggle. */
  sprites: SpriteSet;
  /**
   * Additive field (not in the task contract): previous/next Pokémon for the
   * detail page's ‹ › buttons. Same group only: National Dex (#1–1025) or
   * alternate forms (#10001+). null at either end of a group.
   */
  neighbors: { prev: PokemonRef | null; next: PokemonRef | null };
  /**
   * Additive field (not in the task contract): *all* forms of the species
   * (default, megas, Gigantamax, regional forms, …) for the detail page's
   * "Style" section, in upstream order, this Pokémon included. A species with a
   * single form has just one entry (itself).
   */
  varieties: PokemonVariety[];
}

/**
 * Pixel sprites, absolute GitHub URLs. Any field may be null: many Gen 9
 * Pokémon have no Showdown GIFs, and some forms have no sprites at all.
 */
export interface SpriteSet {
  /** Static 96×96 PNG (`sprites.front_default`). */
  front: string | null;
  /** Static 96×96 PNG (`sprites.back_default`). */
  back: string | null;
  /** Animated GIF (`sprites.other.showdown.front_default`), varying size. */
  frontAnimated: string | null;
  /** Animated GIF (`sprites.other.showdown.back_default`), varying size. */
  backAnimated: string | null;
}
