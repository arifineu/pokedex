import { clsx } from 'clsx';
import { useState } from 'react';
import type { SpriteSet } from '../api/types';

const BOX = 192; // fixed box: Showdown GIFs vary in size, PNGs are 96px (shown at 2×)

type Side = 'front' | 'back';

/** The animated GIF and static PNG for one side (either may be null). */
function sideOf(sprites: SpriteSet, side: Side) {
  return side === 'front'
    ? { gif: sprites.frontAnimated, png: sprites.front }
    : { gif: sprites.backAnimated, png: sprites.back };
}

/**
 * Front/Back sprites: animated Showdown GIF when there is one, static PNG otherwise.
 *
 * Reduced motion without JS: the GIF is only a <source> with
 * media="(prefers-reduced-motion: no-preference)", so reduced-motion users get
 * the PNG and never download the GIF (CSS can't pause a GIF).
 *
 * "front" is the default on server and client, so hydration matches.
 */
export function SpriteToggle({ name, sprites }: { name: string; sprites: SpriteSet }) {
  const [side, setSide] = useState<Side>('front');
  const front = sideOf(sprites, 'front');
  const back = sideOf(sprites, 'back');

  if (!front.gif && !front.png) return null; // nothing to show for the default side
  const hasBack = Boolean(back.gif || back.png);
  const shown: Side = hasBack ? side : 'front';
  const current = shown === 'back' ? back : front;

  return (
    <figure className="flex flex-col items-center gap-3 rounded-(--radius-card) bg-surface p-4 shadow-soft">
      {/* key: a new <picture> per side, so the browser re-evaluates its <source>. */}
      <picture key={shown} className="flex size-48 items-center justify-center">
        {current.gif && (
          <source srcSet={current.gif} type="image/gif" media="(prefers-reduced-motion: no-preference)" />
        )}
        <img
          src={current.png ?? current.gif ?? undefined}
          alt={`${name}, ${shown} sprite`}
          width={BOX}
          height={BOX}
          loading="lazy"
          decoding="async"
          className="pixelated size-48 object-contain"
        />
      </picture>
      {hasBack ? (
        <figcaption>
          <div role="group" aria-label="Sprite view" className="inline-flex rounded-full bg-canvas p-1">
            {(['front', 'back'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={shown === s}
                onClick={() => setSide(s)}
                className={clsx(
                  'rounded-full px-4 py-1.5 text-sm font-semibold capitalize cursor-pointer',
                  'motion-safe:transition-transform motion-safe:duration-150 motion-safe:active:scale-95',
                  shown === s ? 'bg-accent text-ink shadow-soft' : 'text-ink-muted hover:text-ink',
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
