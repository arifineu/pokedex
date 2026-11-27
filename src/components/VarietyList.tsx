import { clsx } from 'clsx';
import { Link } from 'react-router';
import type { PokemonVariety } from '../api/types';
import { useImageStatus } from '../hooks/useImageStatus';

export const NO_VARIETIES_TEXT = 'This Pokémon does not have different form.';

/** Some forms have no official artwork: hide a failed image instead of showing a broken icon. */
function VarietyImage({ id }: { id: number }) {
  const src = `/api/images/pokemon/${id}?w=96`;
  const { ref, status, onLoad, onError } = useImageStatus(src);
  return (
    <img
      ref={ref}
      src={src}
      alt=""
      width={96}
      height={96}
      loading="lazy"
      decoding="async"
      onLoad={onLoad}
      onError={onError}
      className={clsx(
        'size-20 shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:-translate-y-1',
        status === 'error' && 'invisible',
      )}
    />
  );
}

/**
 * "Style": every form of the species (Mega, Gigantamax, regional, …), each
 * linking to its own page. The form being viewed is marked as current.
 * All cards share one height: grid rows are as tall as the tallest card
 * (auto-rows-fr), so a two-line label doesn't make one card taller.
 */
export function VarietyList({ varieties, currentId }: { varieties: PokemonVariety[]; currentId: number }) {
  // Only itself → nothing to switch to.
  if (varieties.length < 2) return <p className="text-ink-muted">{NO_VARIETIES_TEXT}</p>;

  return (
    <ul className="grid auto-rows-fr grid-cols-[repeat(auto-fill,8rem)] gap-3">
      {varieties.map((v) => {
        const current = v.id === currentId;
        return (
          <li key={v.id} className="flex">
            <Link
              to={`/pokemon/${v.name}`}
              aria-current={current ? 'page' : undefined}
              className={clsx(
                'group flex w-full flex-col items-center rounded-2xl bg-surface px-3 pt-2 pb-3 text-center shadow-soft',
                current && 'ring-2 ring-accent',
              )}
            >
              <VarietyImage id={v.id} />
              {/* Fills the remaining height and centres the label, one line or two. */}
              <span className="flex flex-1 items-center font-display text-sm leading-tight font-semibold">{v.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
