import { clsx } from 'clsx';
import { typeStyle } from '../lib/types';

export function TypeBadge({ type }: { type: string }) {
  return <span className={clsx('badge', typeStyle(type).badge)}>{type}</span>;
}

export function TypeBadges({ types, className }: { types: string[]; className?: string }) {
  return (
    <ul className={clsx('flex flex-wrap gap-1.5', className)} aria-label="Types">
      {types.map((type) => (
        // flex: the <li> is exactly the pill's height. As a normal text line it would add
        // descender space under the inline-flex pill, and the card's h-6 row would clip it.
        <li key={type} className="flex">
          <TypeBadge type={type} />
        </li>
      ))}
    </ul>
  );
}
