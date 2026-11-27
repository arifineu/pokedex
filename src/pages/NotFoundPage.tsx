import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-4 py-16 text-center">
      <span aria-hidden="true" className="pokeball block size-28 opacity-20" />
      <h1 className="text-3xl">Pokémon not found</h1>
      <p className="text-ink-muted">We couldn’t find what you were looking for. Check the spelling, or try searching.</p>
      <p className="mt-2 flex flex-wrap justify-center gap-3">
        <Link to="/" className="btn-pill bg-accent">
          ← Back to Pokédex
        </Link>
        <Link to="/search" className="btn-pill">
          Search
        </Link>
      </p>
    </section>
  );
}
