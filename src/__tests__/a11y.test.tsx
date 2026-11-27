// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import axe from 'axe-core';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { ApiClient } from '../api/types';
import type { InitialData } from '../data/route-data';
import { TEAM_KEY } from '../hooks/useTeam';
import { fakeApi, homeList, pikachuDetail, summary } from './fixtures';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

/** Render the whole app (layout + page) at `url`, then run axe on the document. */
async function audit(url: string, api: ApiClient, initial: InitialData | null = null) {
  const { container } = render(
    <MemoryRouter initialEntries={[url]}>
      <App api={api} initialData={{ current: initial }} />
    </MemoryRouter>,
  );
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  const results = await axe.run(container, {
    // jsdom has no layout/computed colours; contrast is checked from the
    // design tokens in design-system.test.ts instead.
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
}

describe('accessibility (axe-core)', () => {
  it('home page', async () => {
    expect(await audit('/', fakeApi(), { key: '/', result: { status: 'ok', data: homeList } })).toEqual([]);
  });

  it('detail page', async () => {
    const initial = { key: '/pokemon/pikachu', result: { status: 'ok' as const, data: pikachuDetail } };
    expect(await audit('/pokemon/pikachu', fakeApi(), initial)).toEqual([]);
  });

  it('search results', async () => {
    const api = fakeApi({
      search: vi.fn(async () => ({
        data: [{ id: 25, name: 'pikachu', image: '/api/images/pokemon/25?w=96' }],
        meta: { query: 'pika', count: 1 },
      })),
    });
    expect(await audit('/search?q=pika', api)).toEqual([]);
  });

  it('team page', async () => {
    localStorage.setItem(TEAM_KEY, '[25,1]');
    const api = fakeApi({ batch: vi.fn(async () => ({ data: [summary('pikachu'), summary('bulbasaur')], notFound: [] })) });
    expect(await audit('/team', api)).toEqual([]);
  });

  it('404 page', async () => {
    expect(await audit('/nope', fakeApi())).toEqual([]);
  });
});
