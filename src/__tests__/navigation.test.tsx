// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiClient, PokemonDetail } from '../api/types';
import { App } from '../App';
import { SKELETON_DELAY_MS } from '../data/route-loader';
import { fakeApi, pikachuDetail } from './fixtures';

const raichu: PokemonDetail = { ...pikachuDetail, id: 26, name: 'raichu' };
const pichu: PokemonDetail = { ...pikachuDetail, id: 172, name: 'pichu' };

/** Records whether a loading skeleton was ever inserted into the page. */
function watchSkeletons(root: HTMLElement) {
  const seen = { skeleton: false };
  const observer = new MutationObserver(() => {
    if (root.querySelector('.skeleton')) seen.skeleton = true;
  });
  observer.observe(root, { childList: true, subtree: true });
  return { seen, stop: () => observer.disconnect() };
}

function renderAt(url: string, api: ApiClient) {
  // SSR-equivalent start: the first page's data is "embedded" like on a full page load.
  const initial = { key: url, result: { status: 'ok' as const, data: pikachuDetail } };
  return render(
    <MemoryRouter initialEntries={[url]}>
      <App api={api} initialData={{ current: initial }} />
    </MemoryRouter>,
  );
}

const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const clickEvolution = (name: RegExp) =>
  fireEvent.click(screen.getAllByRole('link').find((a) => name.test(a.textContent ?? '') && a.getAttribute('href')?.startsWith('/pokemon/'))!);

let scrollTo: ReturnType<typeof vi.fn>;
beforeEach(() => {
  scrollTo = vi.fn();
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('client-side navigation between SSR pages', () => {
  it('fast load: keeps the current page until data arrives, never flashes the skeleton', async () => {
    let resolve!: (d: PokemonDetail) => void;
    const api = fakeApi({ detail: vi.fn(() => new Promise<PokemonDetail>((r) => (resolve = r))) });
    const { container } = renderAt('/pokemon/pikachu', api);
    const watch = watchSkeletons(container);

    clickEvolution(/Raichu/);
    // Still the old page (marked busy), no skeleton, no scroll yet.
    expect(heading()).toBe('Pikachu');
    expect(screen.getByRole('main').getAttribute('aria-busy')).toBe('true');
    expect(scrollTo).not.toHaveBeenCalled();

    await act(async () => resolve(raichu));
    expect(heading()).toBe('Raichu');
    expect(screen.getByRole('main').getAttribute('aria-busy')).toBeNull();
    expect(watch.seen.skeleton).toBe(false);
    expect(scrollTo).toHaveBeenCalledTimes(1); // when the new page appears
    expect(api.detail).toHaveBeenCalledTimes(1); // App and SsrRoute share one load
    watch.stop();
  });

  it(`slow load: shows the skeleton after ${SKELETON_DELAY_MS} ms, then the page`, async () => {
    vi.useFakeTimers();
    let resolve!: (d: PokemonDetail) => void;
    const api = fakeApi({ detail: vi.fn(() => new Promise<PokemonDetail>((r) => (resolve = r))) });
    const { container } = renderAt('/pokemon/pikachu', api);

    clickEvolution(/Raichu/);
    await act(async () => vi.advanceTimersByTime(SKELETON_DELAY_MS - 1));
    expect(heading()).toBe('Pikachu');
    expect(container.querySelector('.skeleton')).toBeNull();

    await act(async () => vi.advanceTimersByTime(1));
    expect(container.querySelector('[aria-busy="true"] .skeleton')).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();

    await act(async () => resolve(raichu));
    expect(heading()).toBe('Raichu');
    expect(container.querySelector('.skeleton')).toBeNull();
    expect(api.detail).toHaveBeenCalledTimes(1); // the skeleton's SsrRoute joined the same load
  });

  it('going back to a page loaded this session is instant (no fetch, no busy state)', async () => {
    const detail = vi.fn<ApiClient['detail']>(async (name) => (name === 'pichu' ? pichu : raichu));
    const { container } = renderAt('/pokemon/pikachu', fakeApi({ detail }));
    clickEvolution(/Raichu/);
    await act(async () => {});
    expect(heading()).toBe('Raichu');
    clickEvolution(/Pichu/);
    await act(async () => {});
    expect(heading()).toBe('Pichu');

    const watch = watchSkeletons(container);
    clickEvolution(/Raichu/);
    expect(heading()).toBe('Raichu'); // same render: straight from the cache
    expect(detail).toHaveBeenCalledTimes(2);
    expect(watch.seen.skeleton).toBe(false);
    watch.stop();
  });

  it('a failed load shows the error page; retry refetches (failures are not cached)', async () => {
    const detail = vi
      .fn<ApiClient['detail']>()
      .mockRejectedValueOnce({ status: 502, code: 'UPSTREAM_ERROR', message: 'Upstream responded with 500' })
      .mockResolvedValueOnce(raichu);
    renderAt('/pokemon/pikachu', fakeApi({ detail }));
    clickEvolution(/Raichu/);
    expect((await screen.findByRole('alert')).textContent).toContain('Upstream responded with 500');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await act(async () => {});
    expect(heading()).toBe('Raichu');
    expect(detail).toHaveBeenCalledTimes(2);
  });

  it('an unknown Pokémon shows the 404 page after loading', async () => {
    const detail = vi.fn<ApiClient['detail']>().mockRejectedValue({ status: 404, code: 'POKEMON_NOT_FOUND', message: 'x' });
    renderAt('/pokemon/pikachu', fakeApi({ detail }));
    clickEvolution(/Raichu/);
    expect(await screen.findByRole('heading', { name: 'Pokémon not found' })).toBeTruthy();
  });

  it('hovering "next" prefetches, so the click renders the next Pokémon immediately', async () => {
    const detail = vi.fn<ApiClient['detail']>(async () => raichu);
    const { container } = renderAt('/pokemon/pikachu', fakeApi({ detail }));
    const next = screen.getByRole('link', { name: /Next Pokémon: Raichu/ });
    fireEvent.mouseEnter(next);
    expect(detail).toHaveBeenCalledWith('raichu', expect.anything());
    await act(async () => {}); // prefetch resolves
    const watch = watchSkeletons(container);
    fireEvent.click(next);
    expect(heading()).toBe('Raichu'); // same render, from the prefetched result
    expect(detail).toHaveBeenCalledTimes(1);
    expect(watch.seen.skeleton).toBe(false);
    watch.stop();
  });

  it('CSR pages switch immediately (nothing to wait for)', async () => {
    renderAt('/pokemon/pikachu', fakeApi());
    fireEvent.click(screen.getByRole('link', { name: 'Team' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('My team');
    expect(screen.getByRole('main').getAttribute('aria-busy')).toBeNull();
  });
});
