import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-3xl font-bold">Pokémon not found</h1>
      <p className="mt-2">We couldn’t find what you were looking for. Check the spelling, or try searching.</p>
      <p className="mt-4 flex gap-4 underline">
        <Link to="/">Back to all Pokémon</Link>
        <Link to="/search">Search</Link>
      </p>
    </main>
  );
}
