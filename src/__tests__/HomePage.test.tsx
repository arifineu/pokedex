// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PokemonListResponse } from '../api/types';
import { RouteDataContext } from '../data/route-data';
import { HomePage, LAST_LIST_PAGE_KEY } from '../pages/HomePage';
import { homeList } from './fixtures';

let location = '';
function Probe() {
  const l = useLocation();
  location = l.pathname + l.search;
  return null;
}

function renderHome(data: PokemonListResponse, url = '/') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/"
          element={
            <RouteDataContext.Provider value={{ data }}>
              <HomePage />
              <Probe />
            </RouteDataContext.Provider>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

const page = (n: number, total = 45): PokemonListResponse => ({
  data: homeList.data.slice(0, 2),
  pagination: {
    limit: 20,
    offset: (n - 1) * 20,
    total,
    nextOffset: n * 20 < total ? n * 20 : null,
    prevOffset: n > 1 ? (n - 2) * 20 : null,
  },
});

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

describe('HomePage', () => {
  it('renders 20 cards with number, name, types and a srcset image', () => {
    renderHome(homeList);
    const cards = screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/pokemon/'));
    expect(cards).toHaveLength(20);
    const img = within(cards[0]!).getByRole('img', { name: 'Bulbasaur' });
    expect(img.getAttribute('srcset')).toBe('/api/images/pokemon/1?w=200 200w, /api/images/pokemon/1?w=475 475w');
    expect(img.getAttribute('src')).toBe('/api/images/pokemon/1?w=200'); // contract field untouched
  });

  it('pagination: prev/next, numbers, current page marked and not a link', () => {
    renderHome(page(2, 45 * 30)); // 68 pages
    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    const current = within(nav).getByText((_, el) => el?.getAttribute('aria-current') === 'page');
    expect(current.tagName).toBe('SPAN');
    expect(current.textContent).toBe('Page 2');
    expect(within(nav).getByRole('link', { name: 'Previous page' }).getAttribute('href')).toBe('/');
    expect(within(nav).getByRole('link', { name: 'Next page' }).getAttribute('href')).toBe('/?page=3');
    const numbers = within(nav)
      .getAllByRole('link')
      .map((a) => a.textContent)
      .filter((t) => t?.startsWith('Page'));
    expect(numbers).toEqual(['Page 1', 'Page 3', 'Page 68']);
  });

  it('jump-to-page navigates client-side, clamped to the last page', () => {
    renderHome(page(1));
    const input = screen.getByLabelText('Jump to page');
    expect(input.getAttribute('max')).toBe('3');
    fireEvent.change(input, { target: { value: '3' } });
    fireEvent.submit(input.closest('form')!);
    expect(location).toBe('/?page=3');
    fireEvent.change(input, { target: { value: '999' } });
    fireEvent.submit(input.closest('form')!);
    expect(location).toBe('/?page=3');
  });

  it('remembers the list page in sessionStorage (after mount)', () => {
    renderHome(page(2));
    expect(sessionStorage.getItem(LAST_LIST_PAGE_KEY)).toBe('/?page=2');
  });

  it('a page past the end shows an empty state with a link to the last page', () => {
    renderHome({ data: [], pagination: { limit: 20, offset: 1980, total: 45, nextOffset: null, prevOffset: 1960 } });
    expect(screen.getByRole('heading', { name: 'This page doesn’t exist' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /last page/ }).getAttribute('href')).toBe('/?page=3');
  });
});
