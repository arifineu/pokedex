import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { displayName, formatDexNumber } from '../lib/format';
import { typeStyle } from '../lib/types';
import type { CardSize } from './CardGrid';
import { TypeBadges } from './TypeBadges';

/**
 * Shared layout boxes: PokemonCard and CardSkeleton use the *same* classes for
 * the card frame, image box and each text line, so a skeleton has exactly the
 * real card's dimensions.
 */
export const CARD_BOX = {
  frame: 'relative flex h-full flex-col rounded-(--radius-card) bg-surface shadow-soft',
  body: { lg: 'px-4 pt-0 pb-5', sm: 'px-3 pt-0 pb-4' },
  // Negative top margin pulls the image above the card's top edge ("poking out").
  // Grid row gaps (CardGrid) are larger than this overlap plus the hover lift.
  image: {
    lg: 'relative mx-auto -mt-10 aspect-square w-full max-w-[200px] sm:-mt-12',
    sm: 'relative mx-auto -mt-8 size-24',
  },
  number: 'mt-3 h-5 text-sm leading-5',
  name: { lg: 'h-7 text-lg leading-7', sm: 'h-6 text-base leading-6' },
  types: 'mt-2 h-6',
} as const;

const IMAGE_PX: Record<CardSize, 96 | 200> = { lg: 200, sm: 96 };

/** Bigger images on the home grid: 475w on wide/dense screens. Built from the id. */
const SRCSET = (id: number) => `/api/images/pokemon/${id}?w=200 200w, /api/images/pokemon/${id}?w=475 475w`;
const SIZES = '(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 45vw';

// Hover *and* keyboard focus, ~225 ms ease-out, transform/opacity only, all behind motion-safe:.
const LIFT_IMAGE =
  'motion-safe:transition-transform motion-safe:duration-[225ms] motion-safe:ease-out ' +
  'motion-safe:group-hover:-translate-y-2 motion-safe:group-hover:scale-[1.06] motion-safe:group-hover:-rotate-2 ' +
  'motion-safe:group-focus-visible:-translate-y-2 motion-safe:group-focus-visible:scale-[1.06] motion-safe:group-focus-visible:-rotate-2';
const SPIN_WATERMARK =
  'motion-safe:transition-transform motion-safe:duration-[225ms] motion-safe:ease-out ' +
  'motion-safe:group-hover:rotate-[18deg] motion-safe:group-focus-visible:rotate-[18deg]';
const LIFT_CARD =
  'motion-safe:transition-transform motion-safe:duration-[225ms] motion-safe:ease-out ' +
  'motion-safe:hover:-translate-y-1 motion-safe:focus-visible:-translate-y-1';

export interface PokemonCardProps {
  id: number;
  name: string;
  /** BFF image URL from the API (w=200 for list/batch, w=96 for search). */
  image: string;
  types?: string[];
  size?: CardSize;
  /** Extra actions below the card (e.g. the team page's Remove button). Kept outside the link. */
  children?: ReactNode;
}

/**
 * One card = one link to the detail page. Pastel gradient keyed to the first
 * type, image poking out of the top edge, lift on hover/focus, fade-in on scroll.
 */
export function PokemonCard({ id, name, image, types, size = 'lg', children }: PokemonCardProps) {
  const label = displayName(name);
  const px = IMAGE_PX[size];

  return (
    // Scroll-driven fade-in: pure CSS, never hidden by default (see main.css).
    <li className="flex flex-col gap-2 motion-safe:fade-in-up">
      <Link
        to={`/pokemon/${name}`}
        className={clsx(
          'group',
          CARD_BOX.frame,
          CARD_BOX.body[size],
          'bg-linear-to-b to-surface to-70%',
          typeStyle(types?.[0]).card,
          LIFT_CARD,
          'focus-visible:outline-offset-4',
        )}
      >
        {/* Deeper shadow fades in (opacity), instead of animating box-shadow. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-(--radius-card) opacity-0 shadow-lifted motion-safe:transition-opacity motion-safe:duration-[225ms] group-hover:opacity-100 group-focus-visible:opacity-100"
        />
        <span className={CARD_BOX.image[size]}>
          <span aria-hidden="true" className={clsx('pokeball absolute inset-[8%]', SPIN_WATERMARK)} />
          <img
            src={image}
            {...(size === 'lg' ? { srcSet: SRCSET(id), sizes: SIZES } : {})}
            alt={label}
            width={px}
            height={px}
            loading="lazy"
            decoding="async"
            className={clsx('relative size-full object-contain drop-shadow-sm', LIFT_IMAGE)}
          />
        </span>
        <span className={clsx(CARD_BOX.number, 'font-display font-medium text-ink-muted tabular-nums')}>
          {formatDexNumber(id)}
        </span>
        <span className={clsx(CARD_BOX.name[size], 'truncate font-display font-semibold')}>{label}</span>
        {types && <TypeBadges types={types} className={clsx(CARD_BOX.types, 'overflow-hidden')} />}
      </Link>
      {children}
    </li>
  );
}
