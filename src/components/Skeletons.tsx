import { clsx } from 'clsx';
import { CardGrid, type CardSize } from './CardGrid';
import { CARD_BOX } from './PokemonCard';

/** Visually hidden status text; the visual blocks are aria-hidden. */
function LoadingText({ label }: { label: string }) {
  return <span className="sr-only">{label}</span>;
}

/** Same frame, image box and line heights as PokemonCard: zero layout shift. */
export function CardSkeleton({ size = 'lg', withTypes = true }: { size?: CardSize; withTypes?: boolean }) {
  return (
    <li aria-hidden="true">
      <div className={clsx(CARD_BOX.frame, CARD_BOX.body[size])}>
        <span className={clsx(CARD_BOX.image[size], 'skeleton block rounded-full')} />
        <span className={clsx(CARD_BOX.number, 'flex items-center')}>
          <span className="skeleton block h-3.5 w-10" />
        </span>
        <span className={clsx(CARD_BOX.name[size], 'flex items-center')}>
          <span className="skeleton block h-4 w-3/4" />
        </span>
        {withTypes && (
          <span className={clsx(CARD_BOX.types, 'flex gap-1.5')}>
            <span className="skeleton block h-6 w-14 rounded-full" />
            <span className="skeleton block h-6 w-12 rounded-full" />
          </span>
        )}
      </div>
    </li>
  );
}

/** Loading state for home, search and team: the real grid filled with card skeletons. */
export function CardGridSkeleton({
  count = 20,
  size = 'lg',
  withTypes = true,
  label = 'Loading…',
}: {
  count?: number;
  size?: CardSize;
  withTypes?: boolean;
  label?: string;
}) {
  return (
    <div aria-busy="true" aria-live="polite">
      <LoadingText label={label} />
      <CardGrid size={size}>
        {Array.from({ length: count }, (_, i) => (
          <CardSkeleton key={i} size={size} withTypes={withTypes} />
        ))}
      </CardGrid>
    </div>
  );
}

/** Loading state for the detail page: hero block, text lines, stat bars. */
export function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite">
      <LoadingText label="Loading Pokémon…" />
      <div aria-hidden="true">
        <div className="mb-6 flex items-center justify-between gap-3">
          <span className="skeleton block h-10 w-48 rounded-full" />
          <span className="skeleton block h-11 w-28 rounded-full sm:w-40" />
        </div>
        <div className="grid gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="flex flex-col gap-4">
            <div className={clsx(CARD_BOX.frame, 'p-6')}>
              <span className="skeleton mx-auto block aspect-square w-full max-w-[475px] rounded-full" />
            </div>
            <div className={clsx(CARD_BOX.frame, 'items-center gap-3 p-4')}>
              <span className="skeleton block size-48" />
              <span className="skeleton block h-9 w-36 rounded-full" />
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <span className="skeleton block h-5 w-16" />
            <span className="skeleton block h-10 w-2/3" />
            <span className="skeleton block h-5 w-1/3" />
            <span className="flex gap-2">
              <span className="skeleton block h-6 w-16 rounded-full" />
              <span className="skeleton block h-6 w-16 rounded-full" />
            </span>
            <span className="skeleton mt-2 block h-4 w-full" />
            <span className="skeleton block h-4 w-11/12" />
            <span className="skeleton block h-4 w-4/5" />
            <div className="mt-4 flex flex-col gap-3">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} className="flex items-center gap-3">
                  <span className="skeleton block h-4 w-16" />
                  <span className="skeleton block h-3 flex-1 rounded-full" />
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
