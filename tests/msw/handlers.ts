import type { RequestHandler } from 'msw';

export const POKEAPI = 'https://pokeapi.co/api/v2';
export const ARTWORK =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

// Fixture-backed PokéAPI/GitHub handlers are added with the endpoints (batches 2–5).
export const handlers: RequestHandler[] = [];
