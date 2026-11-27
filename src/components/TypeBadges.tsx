import { clsx } from 'clsx';
import { typeStyle } from '../lib/types';

export function TypeBadge({ type }: { type: string }) {
  return <span className={clsx('badge', typeStyle(type).badge)}>{type}</span>;
}

export function TypeBadges({ types, className }: { types: string[]; className?: string }) {
  return (
    <ul className={clsx('flex flex-wrap gap-1.5', className)} aria-label="Types">
      {types.map((type) => (
        <li key={type}>
          <TypeBadge type={type} />
        </li>
      ))}
    </ul>
  );
}
