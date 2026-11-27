// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiContext } from '../api/context';
import type { ApiClient, SearchResponse } from '../api/types';
import { SearchPage } from '../pages/SearchPage';
import { fakeApi } from './fixtures';

afterEach(cleanup);

const response = (query: string, names: [number, string][]): SearchResponse => ({
  data: names.map(([id, name]) => ({ id, name, image: `/api/images/pokemon/${id}?w=96` })),
  meta: { query, count: names.length },
});

const probe = { search: '', navType: '' };
function Probe() {
  probe.search = useLocation().search;
  probe.navType = useNavigationType();
  return null;
}

function renderSearch(api: ApiClient, url = '/search') {
  return render(
    <ApiContext.Provider value={api}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route
            path="/search"
            element={
              <>
                <SearchPage />
                <Probe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </ApiContext.Provider>,
  );
}

describe('SearchPage', () => {
  it('idle for queries shorter than 2 characters (no request)', () => {
    const api = fakeApi();
    renderSearch(api, '/search?q=p');
    expect(screen.getByText(/at least 2 characters/i)).toBeTruthy();
    expect(api.search).not.toHaveBeenCalled();
  });

  it('reads ?q= on load, shows skeleton cards while loading, then result cards', async () => {
    let resolve!: (r: SearchResponse) => void;
    const api = fakeApi({ search: vi.fn(() => new Promise<SearchResponse>((r) => (resolve = r))) });
    const { container } = renderSearch(api, '/search?q=pika');

    // Loading = skeleton grid (no spinner), busy + visually hidden label.
    const busy = container.querySelector('[aria-busy="true"]');
    expect(busy).toBeTruthy();
    expect(busy!.querySelectorAll('li[aria-hidden="true"]').length).toBe(10);
    expect(screen.getByText('Searching for “pika”…').className).toContain('sr-only');
    expect(api.search).toHaveBeenCalledWith('pika', 20, expect.objectContaining({ signal: expect.any(AbortSignal) }));

    await act(async () => resolve(response('pika', [[25, 'pikachu']])));
    expect(container.querySelector('[aria-busy="true"]')).toBeNull();
    const card = screen.getByRole('link', { name: /Pikachu/ });
    expect(card.getAttribute('href')).toBe('/pokemon/pikachu');
    const img = screen.getByRole('img', { name: 'Pikachu' });
    expect([img.getAttribute('loading'), img.getAttribute('decoding'), img.getAttribute('width')]).toEqual([
      'lazy',
      'async',
      '96',
    ]);
  });

  it('shows the empty state', async () => {
    renderSearch(fakeApi({ search: vi.fn(async (q: string) => response(q, [])) }), '/search?q=zzz');
    expect(await screen.findByText('No Pokémon match “zzz”.')).toBeTruthy();
  });

  it('shows an error with a working retry', async () => {
    const search = vi
      .fn<ApiClient['search']>()
      .mockRejectedValueOnce(new Error('Upstream did not respond'))
      .mockResolvedValueOnce(response('char', [[4, 'charmander']]));
    renderSearch(fakeApi({ search }), '/search?q=char');
    expect((await screen.findByRole('alert')).textContent).toContain('Upstream did not respond');
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('link', { name: /Charmander/ })).toBeTruthy();
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('debounces 300 ms, syncs ?q= with replace (no history entries), aborts stale requests', async () => {
    vi.useFakeTimers();
    try {
      const signals: AbortSignal[] = [];
      const search = vi.fn<ApiClient['search']>((_q, _limit, options) => {
        signals.push(options!.signal!);
        return new Promise(() => {}); // never resolves
      });
      renderSearch(fakeApi({ search }));
      const input = screen.getByRole('searchbox');

      fireEvent.change(input, { target: { value: 'bu' } });
      fireEvent.change(input, { target: { value: 'Bul' } });
      await act(async () => vi.advanceTimersByTime(299));
      expect(search).not.toHaveBeenCalled();
      await act(async () => vi.advanceTimersByTime(1));
      expect(search).toHaveBeenCalledTimes(1);
      expect(search).toHaveBeenLastCalledWith('bul', 20, expect.anything()); // normalised
      expect(probe.search).toBe('?q=Bul');
      expect(probe.navType).toBe('REPLACE');

      fireEvent.change(input, { target: { value: 'Bulba' } });
      await act(async () => vi.advanceTimersByTime(300));
      expect(search).toHaveBeenCalledTimes(2);
      expect(signals[0]!.aborted).toBe(true);
      expect(signals[1]!.aborted).toBe(false);
      expect(probe.search).toBe('?q=Bulba');

      fireEvent.change(input, { target: { value: '' } });
      await act(async () => vi.advanceTimersByTime(300));
      expect(probe.search).toBe(''); // ?q= removed
      expect(signals[1]!.aborted).toBe(true);
      expect(screen.getByText(/at least 2 characters/i)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});
