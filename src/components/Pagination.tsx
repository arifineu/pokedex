import { clsx } from 'clsx';
import { Link, useNavigate } from 'react-router';
import { paginationItems } from '../lib/pagination';

const ITEM = 'inline-flex h-10 min-w-10 items-center justify-center rounded-full px-3 font-display font-medium tabular-nums';

interface Props {
  page: number;
  totalPages: number;
  href: (page: number) => string;
}

/**
 * ‹ 1 … 4 5 6 … 66 ›  +  "Jump to page".
 * Every page is a real <Link>, so it's in the SSR HTML and works as plain
 * navigation. The jump form is a plain GET (works without JS); with JS it's
 * intercepted for client-side navigation.
 */
export function Pagination({ page, totalPages, href }: Props) {
  const navigate = useNavigate();
  const items = paginationItems(page, totalPages);

  return (
    <nav aria-label="Pagination" className="mt-16 flex flex-col items-center gap-5">
      <ol className="flex flex-wrap items-center justify-center gap-1.5">
        <li>
          {page > 1 ? (
            <Link to={href(page - 1)} rel="prev" className={clsx(ITEM, 'btn-pill')} aria-label="Previous page">
              ‹
            </Link>
          ) : (
            <span className={clsx(ITEM, 'text-ink-muted opacity-60')} aria-hidden="true">
              ‹
            </span>
          )}
        </li>
        {items.map((item, i) =>
          item === 'ellipsis' ? (
            <li key={`e${i}`} className={clsx(ITEM, 'px-1 text-ink-muted')} aria-hidden="true">
              …
            </li>
          ) : (
            <li key={item}>
              {item === page ? (
                <span aria-current="page" className={clsx(ITEM, 'bg-accent shadow-soft')}>
                  <span className="sr-only">Page </span>
                  {item}
                </span>
              ) : (
                <Link to={href(item)} className={clsx(ITEM, 'hover:bg-surface hover:shadow-soft')}>
                  <span className="sr-only">Page </span>
                  {item}
                </Link>
              )}
            </li>
          ),
        )}
        <li>
          {page < totalPages ? (
            <Link to={href(page + 1)} rel="next" className={clsx(ITEM, 'btn-pill')} aria-label="Next page">
              ›
            </Link>
          ) : (
            <span className={clsx(ITEM, 'text-ink-muted opacity-60')} aria-hidden="true">
              ›
            </span>
          )}
        </li>
      </ol>

      <form
        method="get"
        action="/"
        className="flex items-center gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          const value = Number(new FormData(e.currentTarget).get('page'));
          if (!Number.isInteger(value)) return;
          navigate(href(Math.min(Math.max(1, value), totalPages)));
        }}
      >
        <label htmlFor="jump-page" className="text-ink-muted">
          Jump to page
        </label>
        <input
          // Remount per page so the field shows the current page after navigating.
          key={page}
          id="jump-page"
          type="number"
          name="page"
          min={1}
          max={totalPages}
          defaultValue={page}
          required
          inputMode="numeric"
          className="h-10 w-20 rounded-full bg-surface px-3 text-center font-display tabular-nums shadow-soft"
        />
        <button type="submit" className="btn-pill h-10">
          Go
        </button>
      </form>
    </nav>
  );
}
