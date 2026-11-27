import { describe, expect, it } from 'vitest';
import { paginationItems, totalPages } from '../lib/pagination';

const E = 'ellipsis' as const;

describe('paginationItems (first, last, current ±1, ellipsis)', () => {
  it('page 1', () => {
    expect(paginationItems(1, 66)).toEqual([1, 2, E, 66]);
  });

  it('a middle page', () => {
    expect(paginationItems(5, 66)).toEqual([1, E, 4, 5, 6, E, 66]);
    expect(paginationItems(33, 66)).toEqual([1, E, 32, 33, 34, E, 66]);
  });

  it('the last page', () => {
    expect(paginationItems(66, 66)).toEqual([1, E, 65, 66]);
  });

  it('total ≤ 7: every page, no ellipsis', () => {
    expect(paginationItems(1, 1)).toEqual([1]);
    expect(paginationItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(paginationItems(7, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('shows a single hidden page instead of an ellipsis', () => {
    expect(paginationItems(3, 66)).toEqual([1, 2, 3, 4, E, 66]);
    expect(paginationItems(4, 66)).toEqual([1, 2, 3, 4, 5, E, 66]); // 2 instead of "…"
    expect(paginationItems(63, 66)).toEqual([1, E, 62, 63, 64, 65, 66]);
  });

  it('clamps an out-of-range current page and handles no pages', () => {
    expect(paginationItems(99, 8)).toEqual([1, E, 7, 8]);
    expect(paginationItems(0, 8)).toEqual([1, 2, E, 8]);
    expect(paginationItems(1, 0)).toEqual([]);
  });

  it('totalPages = ceil(total / 20), at least 1', () => {
    expect(totalPages(1350, 20)).toBe(68);
    expect(totalPages(40, 20)).toBe(2);
    expect(totalPages(41, 20)).toBe(3);
    expect(totalPages(0, 20)).toBe(1);
  });
});
