import { Link } from 'react-router';
import type { PokemonListResponse } from '../api/types';
import { useRouteData } from '../data/route-data';
import { CardGrid } from '../components/CardGrid';
import { PokemonCard } from '../components/PokemonCard';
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

/** Card grid with the design-system card. Batch 8 adds the full home layout and pagination. */
export function HomePage() {
  const { data, pagination } = useRouteData<PokemonListResponse>();
  return (
    <>
      <h1 className="mb-10 text-3xl sm:text-4xl">All Pokémon</h1>
      <CardGrid size="lg">
        {data.map((p) => (
          <PokemonCard key={p.id} id={p.id} name={p.name} image={p.image} types={p.types} />
        ))}
      </CardGrid>
      <nav aria-label="Pagination" className="mt-12 flex justify-center gap-3">
        {pagination.prevOffset !== null && (
          <Link to={pageHref(pagination.prevOffset / PAGE_SIZE + 1)} className="btn-pill">
            ← Previous
          </Link>
        )}
        {pagination.nextOffset !== null && (
          <Link to={pageHref(pagination.nextOffset / PAGE_SIZE + 1)} className="btn-pill">
            Next →
          </Link>
        )}
      </nav>
    </>
  );
}
