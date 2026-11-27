import { useEffect } from 'react';
import { Link } from 'react-router';
import type { PokemonListResponse } from '../api/types';
import { CardGrid } from '../components/CardGrid';
import { Pagination } from '../components/Pagination';
import { PokemonCard } from '../components/PokemonCard';
import { useRouteData } from '../data/route-data';
import { formatNumber } from '../lib/format';
import { DEFAULT_DESCRIPTION, SITE_NAME, pageTitle, type HeadTags } from '../lib/head';
import { totalPages } from '../lib/pagination';
import type { HeadArgs, LoaderArgs } from '../routes';

export const PAGE_SIZE = 20;
/** The detail page's "Back to Pokédex" button reads this (after mount). */
export const LAST_LIST_PAGE_KEY = 'pokedex:lastListPage';

/** `?page=N` (int ≥ 1). Anything invalid (0, negative, non-numeric) falls back to page 1. */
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

/** Page 1 is canonical "/" (one cache key for the landing page). */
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

export function HomePage() {
  const { data, pagination } = useRouteData<PokemonListResponse>();
  const page = Math.floor(pagination.offset / PAGE_SIZE) + 1;
  const pages = totalPages(pagination.total, PAGE_SIZE);

  // Remember the list page for the detail page's back button. Effect only:
  // sessionStorage must never influence the server/hydration render.
  useEffect(() => {
    try {
      sessionStorage.setItem(LAST_LIST_PAGE_KEY, pageHref(page));
    } catch {
      // storage disabled: the back button just goes to "/"
    }
  }, [page]);

  if (data.length === 0) {
    return (
      <section className="mx-auto flex max-w-xl flex-col items-center gap-4 py-16 text-center">
        <span aria-hidden="true" className="pokeball block size-28 opacity-20" />
        <h1 className="text-3xl">This page doesn’t exist</h1>
        <p className="text-ink-muted">
          There are {formatNumber(pages)} pages of Pokémon. Page {formatNumber(page)} is past the end.
        </p>
        <Link to={pageHref(pages)} className="btn-pill bg-accent">
          Go to the last page ({formatNumber(pages)})
        </Link>
      </section>
    );
  }

  return (
    <>
      {/* Fixed layout (no flex-wrap): a web-font swap must not re-wrap this and push the grid down (CLS). */}
      <header className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-3xl sm:text-4xl">All Pokémon</h1>
        <p className="font-display text-ink-muted tabular-nums">
          {formatNumber(pagination.total)} Pokémon · page {formatNumber(page)} of {formatNumber(pages)}
        </p>
      </header>
      <CardGrid size="lg">
        {data.map((p) => (
          <PokemonCard key={p.id} id={p.id} name={p.name} image={p.image} types={p.types} />
        ))}
      </CardGrid>
      <Pagination page={page} totalPages={pages} href={pageHref} />
    </>
  );
}
