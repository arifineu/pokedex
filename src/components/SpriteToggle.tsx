import { clsx } from 'clsx';
import { useState } from 'react';
import type { PokemonDetail } from '../api/types';

const SIZE = 192; // 96px pixel art shown at 2×

type Side = 'front' | 'back';

/**
 * Front/Back pixel sprites. Front is the default on server and client, so
 * hydration matches. No back sprite → front only, no toggle. No sprites → nothing.
 */
export function SpriteToggle({ name, sprites }: { name: string; sprites: PokemonDetail['sprites'] }) {
  const [side, setSide] = useState<Side>('front');
  const hasToggle = Boolean(sprites.front && sprites.back);
  const shown: Side = hasToggle ? side : sprites.front ? 'front' : 'back';
  const src = sprites[shown];
  if (!src) return null;

  return (
    <figure className="flex flex-col items-center gap-3 rounded-(--radius-card) bg-surface p-4 shadow-soft">
      <img
        key={src}
        src={src}
        alt={`${name}, ${shown} sprite`}
        width={SIZE}
        height={SIZE}
        loading="lazy"
        decoding="async"
        className="pixelated size-48"
      />
      {hasToggle ? (
        <figcaption>
          <div role="group" aria-label="Sprite view" className="inline-flex rounded-full bg-canvas p-1">
            {(['front', 'back'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={side === s}
                onClick={() => setSide(s)}
                className={clsx(
                  'rounded-full px-4 py-1.5 text-sm font-semibold capitalize',
                  side === s ? 'bg-accent text-ink shadow-soft' : 'text-ink-muted hover:text-ink',
                )}
              >
                {s}
              </button>
            ))}
          </div>
        </figcaption>
      ) : (
        <figcaption className="text-sm text-ink-muted">Front sprite</figcaption>
      )}
    </figure>
  );
}
