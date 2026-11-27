import { Link } from 'react-router';
import type { PokemonListResponse } from '../api/types';
import { useRouteData } from '../data/route-data';
import { displayName, formatDexNumber } from '../lib/format';
import { DEFAULT_DESCRIPTION, SITE_NAME, pageTitle, type HeadTags } from '../lib/head';
import type { HeadArgs, LoaderArgs } from '../routes';

export const PAGE_SIZE = 20;

/** `?page=N` (int ≥ 1). Anything invalid falls back to page 1 instead of failing. */
export function parsePage(search: URLSearchParams): number {
  const raw = search.get('page');
  if (raw && /^\d{1,6}$/.test(raw)) {
    const page = Number(raw);
    if (page >= 1) return page;
  }
  return 1;
}

export function loadHome({ search, api, signal }: LoaderArgs): Promise<PokemonListResponse> {
  const page = parsePage(search);
  return api.list({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }, { signal });
}

export const pageHref = (page: number) => (page <= 1 ? '/' : `/?page=${page}`);

export function homeHead(_data: PokemonListResponse, { publicUrl, search }: HeadArgs): HeadTags {
  const page = parsePage(search);
  const title = page > 1 ? pageTitle(`Page ${page}`) : SITE_NAME;
  return {
    title,
    meta: [
      { name: 'description', content: DEFAULT_DESCRIPTION },
      { property: 'og:title', content: title },
      { property: 'og:description', content: DEFAULT_DESCRIPTION },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: `${publicUrl}${pageHref(page)}` },
      { name: 'twitter:card', content: 'summary' },
    ],
  };
}

/** Minimal SSR page for the SSR core. The real grid + pagination arrive in batch 8. */
export function HomePage() {
  const { data, pagination } = useRouteData<PokemonListResponse>();
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-bold">All Pokémon</h1>
      <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {data.map((p) => (
          <li key={p.id}>
            <Link to={`/pokemon/${p.name}`} className="underline">
              {formatDexNumber(p.id)} {displayName(p.name)}
            </Link>
          </li>
        ))}
      </ul>
      <nav aria-label="Pagination" className="mt-6 flex gap-4 underline">
        {pagination.prevOffset !== null && <Link to={pageHref(pagination.prevOffset / PAGE_SIZE + 1)}>Previous</Link>}
        {pagination.nextOffset !== null && <Link to={pageHref(pagination.nextOffset / PAGE_SIZE + 1)}>Next</Link>}
      </nav>
    </main>
  );
}
