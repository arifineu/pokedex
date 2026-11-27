import { clsx } from 'clsx';
import { Link } from 'react-router';
import type { PokemonDetail, PokemonRef } from '../api/types';
import { usePrefetch } from '../data/route-loader';
import { displayName, formatDexNumber } from '../lib/format';

const ITEM =
  'inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold tabular-nums';

function Step({ to, direction }: { to: PokemonRef | null; direction: 'prev' | 'next' }) {
  const prefetch = usePrefetch();
  const arrow = direction === 'prev' ? '←' : '→';
  const word = direction === 'prev' ? 'Previous' : 'Next';

  if (!to) {
    // Start/end of the Pokédex: keep the slot (no layout shift), but not a link.
    return (
      <span className={clsx(ITEM, 'text-ink-muted opacity-50')} aria-disabled="true" title={`No ${word.toLowerCase()} Pokémon`}>
        <span aria-hidden="true">{arrow}</span>
        <span className="sr-only">No {word.toLowerCase()} Pokémon</span>
      </span>
    );
  }

  const href = `/pokemon/${to.name}`;
  const label = `${word} Pokémon: ${displayName(to.name)} (${formatDexNumber(to.id)})`;
  return (
    <Link
      to={href}
      rel={direction}
      aria-label={label}
      title={label}
      onMouseEnter={() => prefetch(href)}
      onFocus={() => prefetch(href)}
      onTouchStart={() => prefetch(href)}
      className={clsx(
        ITEM,
        'text-ink hover:bg-accent focus-visible:bg-accent',
        direction === 'next' && 'flex-row-reverse',
      )}
    >
      <span aria-hidden="true">{arrow}</span>
      <span aria-hidden="true" className="hidden font-display font-medium text-ink-muted sm:inline">
        {formatDexNumber(to.id)}
      </span>
    </Link>
  );
}

/** ‹ previous · next › Pokémon, as a pill group. Plain links: in the SSR HTML, work without JS. */
export function PokemonPager({ neighbors }: { neighbors: PokemonDetail['neighbors'] }) {
  return (
    <nav aria-label="Previous and next Pokémon">
      <div className="inline-flex items-center gap-0.5 rounded-full bg-surface p-1 shadow-soft">
        <Step to={neighbors.prev} direction="prev" />
        <span aria-hidden="true" className="h-5 w-px bg-mist" />
        <Step to={neighbors.next} direction="next" />
      </div>
    </nav>
  );
}
