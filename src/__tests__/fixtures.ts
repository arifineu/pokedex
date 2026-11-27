import { vi } from 'vitest';
import {
  toDetail,
  toSummary,
  type RawEvolutionChain,
  type RawPokemon,
  type RawSpecies,
} from '../../server/services/transform';
import { readFixture } from '../../tests/msw/handlers';
import type { ApiClient, PokemonListResponse } from '../api/types';

export const pikachuDetail = toDetail(
  readFixture<RawPokemon>('pokemon/pikachu.json'),
  readFixture<RawSpecies>('species/25.json'),
  readFixture<RawEvolutionChain>('evolution-chain/10.json'),
  { prev: { id: 24, name: 'arbok' }, next: { id: 26, name: 'raichu' } },
);

const firstPage = readFixture<{ count: number; results: { name: string }[] }>('list-0-20.json');
export const homeList: PokemonListResponse = {
  data: firstPage.results.map((r) => toSummary(readFixture<RawPokemon>(`pokemon/${r.name}.json`))),
  pagination: { limit: 20, offset: 0, total: firstPage.count, nextOffset: 20, prevOffset: null },
};

export const summary = (name: string) => toSummary(readFixture<RawPokemon>(`pokemon/${name}.json`));

/** ApiClient whose methods are spies; any method without an override rejects. */
export function fakeApi(overrides: Partial<ApiClient> = {}) {
  const fail = () => Promise.reject(new Error('unexpected API call'));
  return {
    list: vi.fn<ApiClient['list']>(overrides.list ?? fail),
    detail: vi.fn<ApiClient['detail']>(overrides.detail ?? fail),
    batch: vi.fn<ApiClient['batch']>(overrides.batch ?? fail),
    search: vi.fn<ApiClient['search']>(overrides.search ?? fail),
  } satisfies ApiClient;
}
