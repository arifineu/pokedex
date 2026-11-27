export type PageItem = number | 'ellipsis';

/**
 * Numbered pagination with ellipsis windowing: first, last, and current ±1.
 *   (5, 66) → [1, …, 4, 5, 6, …, 66]
 * Up to 7 pages are all shown. A gap of exactly one page shows that page
 * instead of an ellipsis (an ellipsis standing for a single number is silly).
 */
export function paginationItems(current: number, total: number): PageItem[] {
  if (total <= 0) return [];
  const page = Math.min(Math.max(1, current), total);
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const pages = new Set([1, total, page - 1, page, page + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...pages].sort((a, b) => a - b);

  const items: PageItem[] = [];
  let prev = 0;
  for (const p of sorted) {
    if (p - prev === 2) items.push(prev + 1); // one hidden page: just show it
    else if (p - prev > 2) items.push('ellipsis');
    items.push(p);
    prev = p;
  }
  return items;
}

export const totalPages = (total: number, pageSize: number) => Math.max(1, Math.ceil(total / pageSize));
