import { clsx } from 'clsx';
import type { ReactNode } from 'react';

export type CardSize = 'lg' | 'sm';

/**
 * The one grid used by real cards *and* their skeletons, so loading → loaded
 * causes no layout shift. lg: 2 / 3 / 4 columns (home). sm: search and team.
 * overflow stays visible and the row gap is large, for images that poke out (batch 8).
 */
export const GRID_CLASSES: Record<CardSize, string> = {
  lg: 'grid grid-cols-2 gap-x-4 gap-y-14 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-16 lg:grid-cols-4',
  sm: 'grid grid-cols-2 gap-x-4 gap-y-12 sm:grid-cols-3 lg:grid-cols-5',
};

export function CardGrid({ size, children, className }: { size: CardSize; children: ReactNode; className?: string }) {
  return <ul className={clsx(GRID_CLASSES[size], 'overflow-visible', className)}>{children}</ul>;
}
