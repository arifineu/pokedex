// @vitest-environment jsdom
import { act } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serialize } from '../../server/html';
import { App } from '../App';
import { consumeInitialData } from '../data/initial-data';
import { render } from '../entry-server';
import { TEAM_KEY } from '../hooks/useTeam';
import { LAST_LIST_PAGE_KEY } from '../pages/HomePage';
import { fakeApi, homeList, pikachuDetail } from './fixtures';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleError = vi.spyOn(console, 'error');
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  consoleError.mockRestore();
});

/** Server-render `url`, put HTML + payload in the DOM, hydrate exactly like entry-client. */
async function ssrThenHydrate(url: string) {
  const serverApi = fakeApi({ list: vi.fn(async () => homeList), detail: vi.fn(async () => pikachuDetail) });
  const result = await render(url, { api: serverApi, publicUrl: 'http://localhost:3000' });

  window.history.replaceState(null, '', url);
  document.body.innerHTML = `<div id="root" data-render-mode="ssr">${result.html}</div>`;
  // Same round trip as the real page: serialised into a <script>, parsed by the browser.
  window.__INITIAL_DATA__ = JSON.parse(serialize(result.data));

  const clientApi = fakeApi(); // any call = a refetch = failure
  const recoverable: unknown[] = [];
  const container = document.getElementById('root')!;
  await act(async () => {
    root = hydrateRoot(
      container,
      <BrowserRouter>
        <App api={clientApi} initialData={{ current: consumeInitialData() }} />
      </BrowserRouter>,
      { onRecoverableError: (err) => recoverable.push(err) },
    );
  });
  return { result, clientApi, recoverable, container };
}

describe('hydration of SSR pages', () => {
  it('/pokemon/pikachu hydrates without mismatch and without refetching', async () => {
    const { clientApi, recoverable, container } = await ssrThenHydrate('/pokemon/pikachu');
    expect(recoverable).toEqual([]);
    expect(consoleError).not.toHaveBeenCalled();
    expect(clientApi.detail).not.toHaveBeenCalled();
    expect(window.__INITIAL_DATA__).toBeUndefined(); // read once, then deleted
    expect(container.querySelector('h1')?.textContent).toBe('Pikachu');
  });

  it('team (localStorage) and the back link (sessionStorage) apply after hydration, without mismatch', async () => {
    localStorage.setItem(TEAM_KEY, JSON.stringify([25]));
    sessionStorage.setItem(LAST_LIST_PAGE_KEY, '/?page=4');
    const { result, recoverable, container } = await ssrThenHydrate('/pokemon/pikachu');
    // The server can't know either…
    expect(result.html).toContain('Add Pikachu to team');
    expect(result.html).toMatch(/href="\/"[^>]*>.*Back to Pokédex/);
    // …and the client updates right after hydrating, with no mismatch.
    expect(recoverable).toEqual([]);
    expect(consoleError).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Remove Pikachu from team');
    const back = [...container.querySelectorAll('a')].find((a) => a.textContent?.includes('Back to Pokédex'));
    expect(back?.getAttribute('href')).toBe('/?page=4');
  });

  it('/ hydrates without mismatch and without refetching', async () => {
    const { clientApi, recoverable, container } = await ssrThenHydrate('/');
    expect(recoverable).toEqual([]);
    expect(consoleError).not.toHaveBeenCalled();
    expect(clientApi.list).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Bulbasaur');
  });

  it('the 404 page hydrates without mismatch', async () => {
    const api = fakeApi({ detail: vi.fn(async () => Promise.reject({ status: 404, code: 'POKEMON_NOT_FOUND', message: 'x' })) });
    const result = await render('/pokemon/nope', { api, publicUrl: 'http://localhost:3000' });
    expect(result.status).toBe(404);
    window.history.replaceState(null, '', '/pokemon/nope');
    document.body.innerHTML = `<div id="root">${result.html}</div>`;
    window.__INITIAL_DATA__ = JSON.parse(serialize(result.data));
    const recoverable: unknown[] = [];
    await act(async () => {
      root = hydrateRoot(
        document.getElementById('root')!,
        <BrowserRouter>
          <App api={fakeApi()} initialData={{ current: consumeInitialData() }} />
        </BrowserRouter>,
        { onRecoverableError: (err) => recoverable.push(err) },
      );
    });
    expect(recoverable).toEqual([]);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('client-side navigation after hydration fetches through the ApiClient', async () => {
    const { clientApi, container } = await ssrThenHydrate('/');
    clientApi.detail.mockResolvedValue(pikachuDetail);
    const link = [...container.querySelectorAll('a')].find((a) => a.getAttribute('href') === '/pokemon/bulbasaur')!;
    await act(async () => {
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    });
    expect(clientApi.detail).toHaveBeenCalledWith('bulbasaur', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(document.title).toBe('Pikachu · Pokédex'); // head() re-applied on navigation
  });
});
