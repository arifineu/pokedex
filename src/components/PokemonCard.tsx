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
  body: { lg: 'px-4 pt-4 pb-5', sm: 'px-3 pt-3 pb-4' },
  image: { lg: 'relative mx-auto aspect-square w-full max-w-[200px]', sm: 'relative mx-auto size-24' },
  number: 'mt-3 h-5 text-sm leading-5',
  name: { lg: 'h-7 text-lg leading-7', sm: 'h-6 text-base leading-6' },
  types: 'mt-2 h-6',
} as const;

const IMAGE_PX: Record<CardSize, 96 | 200> = { lg: 200, sm: 96 };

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

/** One card = one link to the detail page. Pastel gradient keyed to the first type. */
export function PokemonCard({ id, name, image, types, size = 'lg', children }: PokemonCardProps) {
  const label = displayName(name);
  const px = IMAGE_PX[size];

  return (
    <li className="flex flex-col gap-2">
      <Link
        to={`/pokemon/${name}`}
        className={clsx(
          CARD_BOX.frame,
          CARD_BOX.body[size],
          'bg-linear-to-b to-surface to-70%',
          typeStyle(types?.[0]).card,
          'focus-visible:outline-offset-4',
        )}
      >
        <span className={CARD_BOX.image[size]}>
          <span aria-hidden="true" className="pokeball absolute inset-[8%]" />
          <img
            src={image}
            alt={label}
            width={px}
            height={px}
            loading="lazy"
            decoding="async"
            className="relative size-full object-contain"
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
