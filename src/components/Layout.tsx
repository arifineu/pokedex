import { clsx } from 'clsx';
import { useEffect, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/search', label: 'Search', end: false },
  { to: '/team', label: 'Team', end: false },
] as const;

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  // New page → start at the top (effect: never affects the first render).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:shadow-lifted"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 bg-canvas/85 backdrop-blur supports-[backdrop-filter]:bg-canvas/70">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link to="/" className="group flex items-center gap-2 font-display text-xl font-semibold">
            <span
              aria-hidden="true"
              className="relative size-7 overflow-hidden rounded-full bg-accent shadow-soft motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:rotate-[20deg]"
            >
              <span className="absolute inset-x-0 bottom-0 h-1/2 bg-surface" />
              <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-ink" />
              <span className="absolute top-1/2 left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-surface" />
            </span>
            Pokédex
          </Link>
          <nav aria-label="Main">
            <ul className="flex items-center gap-1 rounded-full bg-surface p-1 shadow-soft">
              {NAV.map(({ to, label, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      clsx(
                        'block rounded-full px-4 py-1.5 text-sm font-semibold motion-safe:transition-colors',
                        isActive ? 'bg-accent text-ink' : 'text-ink-muted hover:bg-canvas hover:text-ink',
                      )
                    }
                  >
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-20">
        {children}
      </main>

      <footer className="mx-auto w-full max-w-6xl px-4 pb-10 text-sm text-ink-muted">
        Data from{' '}
        <a href="https://pokeapi.co" className="underline underline-offset-2 hover:text-ink">
          PokéAPI
        </a>
        . Pokémon and Pokémon names are trademarks of Nintendo.
      </footer>
    </div>
  );
}
