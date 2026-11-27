import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useApi } from '../api/context';
import { isAbortError, type SearchResult } from '../api/types';
import { CardGrid } from '../components/CardGrid';
import { PokemonCard } from '../components/PokemonCard';
import { CardGridSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorState } from '../components/States';
import { useDebounce } from '../hooks/useDebounce';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export const MIN_QUERY = 2;
export const DEBOUNCE_MS = 300;
export const RESULT_LIMIT = 20;

type SearchState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'error'; query: string; message: string }
  | { status: 'done'; query: string; results: SearchResult[] };

const normalise = (q: string) => q.trim().toLowerCase();

/** CSR: the server sends an empty shell; everything below runs in the browser. */
export function SearchPage() {
  useDocumentTitle('Search');
  const api = useApi();
  const [searchParams, setSearchParams] = useSearchParams();
  // Reading ?q= on load starts the search (useDebounce returns the initial value immediately).
  const [input, setInput] = useState(() => searchParams.get('q') ?? '');
  const debounced = useDebounce(input, DEBOUNCE_MS);
  const query = normalise(debounced);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<SearchState>({ status: 'idle' });

  // Keep ?q= in sync without adding history entries (replaceState).
  useEffect(() => {
    const current = searchParams.get('q') ?? '';
    const next = debounced.trim();
    if (current !== next) setSearchParams(next ? { q: next } : {}, { replace: true });
  }, [debounced, searchParams, setSearchParams]);

  useEffect(() => {
    if (query.length < MIN_QUERY) {
      setState({ status: 'idle' });
      return;
    }
    // Abort the previous request so a slow, stale response can't overwrite a newer one.
    const controller = new AbortController();
    setState({ status: 'loading', query });
    api.search(query, RESULT_LIMIT, { signal: controller.signal }).then(
      (res) => setState({ status: 'done', query, results: res.data }),
      (err: unknown) => {
        if (isAbortError(err)) return;
        setState({ status: 'error', query, message: err instanceof Error ? err.message : 'Search failed' });
      },
    );
    return () => controller.abort();
  }, [api, query, attempt]);

  return (
    <>
      <h1 className="mb-6 text-3xl sm:text-4xl">Search</h1>
      <form role="search" className="mb-10" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="search-input" className="sr-only">
          Pokémon name
        </label>
        <input
          id="search-input"
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search by name, e.g. pika"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          className="h-14 w-full rounded-full bg-surface px-6 text-lg shadow-soft placeholder:text-ink-muted"
        />
      </form>

      <div aria-live="polite">
        {state.status === 'idle' && (
          <EmptyState title="Find a Pokémon">
            <p className="text-ink-muted">Type at least {MIN_QUERY} characters to search.</p>
          </EmptyState>
        )}
        {state.status === 'loading' && (
          <CardGridSkeleton size="sm" count={10} withTypes={false} label={`Searching for “${state.query}”…`} />
        )}
        {state.status === 'error' && <ErrorState message={state.message} onRetry={() => setAttempt((a) => a + 1)} />}
        {state.status === 'done' &&
          (state.results.length === 0 ? (
            <EmptyState title={`No Pokémon match “${state.query}”.`}>
              <p className="text-ink-muted">Check the spelling or try a shorter name.</p>
            </EmptyState>
          ) : (
            <>
              <p className="mb-2 text-ink-muted">
                {state.results.length} result{state.results.length === 1 ? '' : 's'} for “{state.query}”
              </p>
              <CardGrid size="sm">
                {state.results.map((r) => (
                  <PokemonCard key={r.id} id={r.id} name={r.name} image={r.image} size="sm" />
                ))}
              </CardGrid>
            </>
          ))}
      </div>
    </>
  );
}
