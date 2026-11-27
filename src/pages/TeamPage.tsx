import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useApi } from '../api/context';
import { isAbortError, type PokemonSummary } from '../api/types';
import { CardGrid } from '../components/CardGrid';
import { PokemonCard } from '../components/PokemonCard';
import { CardGridSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorState } from '../components/States';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { TEAM_MAX, teamStore, useTeam } from '../hooks/useTeam';
import { displayName } from '../lib/format';

type FetchState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'done'; members: PokemonSummary[] };

/** CSR: the team lives in localStorage, which the server can't read. */
export function TeamPage() {
  useDocumentTitle('Team');
  const api = useApi();
  const { ids } = useTeam();
  const [state, setState] = useState<FetchState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // Only fetch when the team holds an id we haven't loaded yet (removing never refetches).
  const loaded = state.status === 'done' ? new Set(state.members.map((m) => m.id)) : new Set<number>();
  const needsFetch = ids.some((id) => !loaded.has(id));
  const idsKey = ids.join(',');

  useEffect(() => {
    if (!needsFetch || idsKey === '') return;
    const controller = new AbortController();
    setState({ status: 'loading' });
    api.batch(idsKey.split(',').map(Number), { signal: controller.signal }).then(
      (res) => {
        // Ids that no longer exist upstream are dropped from storage.
        if (res.notFound.length > 0) teamStore.remove(...res.notFound);
        setState({ status: 'done', members: res.data });
      },
      (err: unknown) => {
        if (isAbortError(err)) return;
        setState({ status: 'error', message: err instanceof Error ? err.message : 'Could not load your team' });
      },
    );
    return () => controller.abort();
  }, [api, idsKey, needsFetch, attempt]);

  const header = (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-2">
      <h1 className="text-3xl sm:text-4xl">My team</h1>
      <p className="font-display text-ink-muted tabular-nums">
        {ids.length} / {TEAM_MAX}
      </p>
    </header>
  );

  if (ids.length === 0) {
    return (
      <>
        {header}
        <EmptyState title="Your team is empty">
          <p className="text-ink-muted">Open any Pokémon and choose “Add to team”. You can pick up to {TEAM_MAX}.</p>
          <Link to="/" className="btn-pill bg-accent">
            Browse Pokémon
          </Link>
        </EmptyState>
      </>
    );
  }

  if (state.status === 'error') {
    return (
      <>
        {header}
        <ErrorState message={state.message} onRetry={() => setAttempt((a) => a + 1)} />
      </>
    );
  }

  if (state.status === 'loading' || needsFetch) {
    return (
      <>
        {header}
        <CardGridSkeleton size="sm" count={ids.length} label="Loading your team…" />
      </>
    );
  }

  // Keep the user's order; hide members removed since the last fetch.
  const byId = new Map(state.members.map((m) => [m.id, m]));
  const members = ids.map((id) => byId.get(id)).filter((m): m is PokemonSummary => m !== undefined);

  return (
    <>
      {header}
      <CardGrid size="sm">
        {members.map((m) => (
          <PokemonCard key={m.id} id={m.id} name={m.name} image={m.image} types={m.types} size="sm">
            <button
              type="button"
              className="btn-pill self-center text-sm cursor-pointer"
              onClick={() => teamStore.remove(m.id)}
            >
              Remove <span className="sr-only">{displayName(m.name)}</span>
            </button>
          </PokemonCard>
        ))}
      </CardGrid>
    </>
  );
}
