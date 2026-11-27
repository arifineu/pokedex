import { clsx } from 'clsx';
import { Link } from 'react-router';
import type { EvolutionEntry } from '../api/types';
import { displayName } from '../lib/format';

export function EvolutionChain({ chain, currentId }: { chain: EvolutionEntry[]; currentId: number }) {
  if (chain.length <= 1) return <p className="text-ink-muted">This Pokémon does not evolve.</p>;

  return (
    <ol className="flex flex-wrap items-center gap-3">
      {chain.map((e, i) => {
        const current = e.id === currentId;
        return (
          <li key={e.id} className="flex items-center gap-3">
            {i > 0 && (
              <span aria-hidden="true" className="text-ink-muted">
                →
              </span>
            )}
            <Link
              to={`/pokemon/${e.name}`}
              aria-current={current ? 'page' : undefined}
              className={clsx(
                'group flex flex-col items-center rounded-2xl bg-surface px-3 pt-2 pb-3 shadow-soft',
                current && 'ring-2 ring-accent',
              )}
            >
              <img
                src={`/api/images/pokemon/${e.id}?w=96`}
                alt=""
                width={96}
                height={96}
                loading="lazy"
                decoding="async"
                className="size-20 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:-translate-y-1"
              />
              <span className="font-display text-sm font-semibold">{displayName(e.name)}</span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
