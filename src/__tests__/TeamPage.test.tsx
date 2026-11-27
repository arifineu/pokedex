// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiContext } from '../api/context';
import type { ApiClient, BatchResponse } from '../api/types';
import { TEAM_KEY } from '../hooks/useTeam';
import { TeamPage } from '../pages/TeamPage';
import { fakeApi, summary } from './fixtures';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const renderTeam = (api: ApiClient) =>
  render(
    <ApiContext.Provider value={api}>
      <MemoryRouter initialEntries={['/team']}>
        <TeamPage />
      </MemoryRouter>
    </ApiContext.Provider>,
  );

const batchOf = (...names: string[]): BatchResponse => ({ data: names.map(summary), notFound: [] });

describe('TeamPage', () => {
  it('empty state links home (no request)', () => {
    const api = fakeApi();
    renderTeam(api);
    expect(screen.getByText('Your team is empty')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Browse Pokémon' }).getAttribute('href')).toBe('/');
    expect(api.batch).not.toHaveBeenCalled();
  });

  it('ignores corrupt storage (empty state)', () => {
    localStorage.setItem(TEAM_KEY, '{"oops"');
    renderTeam(fakeApi());
    expect(screen.getByText('Your team is empty')).toBeTruthy();
  });

  it('shows one skeleton card per member while loading, then the team in stored order', async () => {
    localStorage.setItem(TEAM_KEY, '[25,1,4]');
    let resolve!: (r: BatchResponse) => void;
    const api = fakeApi({ batch: vi.fn(() => new Promise<BatchResponse>((r) => (resolve = r))) });
    const { container } = renderTeam(api);

    const busy = container.querySelector('[aria-busy="true"]');
    expect(busy!.querySelectorAll('li[aria-hidden="true"]')).toHaveLength(3);
    expect(api.batch).toHaveBeenCalledWith([25, 1, 4], expect.objectContaining({ signal: expect.any(AbortSignal) }));

    // Server returns a different order: the page keeps the user's.
    await act(async () => resolve(batchOf('bulbasaur', 'charmander', 'pikachu')));
    const names = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(names).toEqual(['/pokemon/pikachu', '/pokemon/bulbasaur', '/pokemon/charmander']);
    expect(screen.getByText('3 / 6')).toBeTruthy();
  });

  it('Remove drops a member without refetching', async () => {
    localStorage.setItem(TEAM_KEY, '[25,1]');
    const api = fakeApi({ batch: vi.fn(async () => batchOf('pikachu', 'bulbasaur')) });
    renderTeam(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Pikachu' }));
    expect(localStorage.getItem(TEAM_KEY)).toBe('[1]');
    expect(screen.queryByRole('link', { name: /Pikachu/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Bulbasaur/ })).toBeTruthy();
    expect(api.batch).toHaveBeenCalledTimes(1);
  });

  it('removing the last member shows the empty state', async () => {
    localStorage.setItem(TEAM_KEY, '[25]');
    renderTeam(fakeApi({ batch: vi.fn(async () => batchOf('pikachu')) }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Pikachu' }));
    expect(screen.getByText('Your team is empty')).toBeTruthy();
  });

  it('drops ids reported in notFound from storage', async () => {
    localStorage.setItem(TEAM_KEY, '[25,99999]');
    const api = fakeApi({ batch: vi.fn(async () => ({ data: [summary('pikachu')], notFound: [99999] })) });
    renderTeam(api);
    expect(await screen.findByRole('link', { name: /Pikachu/ })).toBeTruthy();
    expect(localStorage.getItem(TEAM_KEY)).toBe('[25]');
    expect(api.batch).toHaveBeenCalledTimes(1); // no refetch loop
  });

  it('shows an error with a working retry', async () => {
    localStorage.setItem(TEAM_KEY, '[25]');
    const batch = vi
      .fn<ApiClient['batch']>()
      .mockRejectedValueOnce(new Error('Upstream responded with 503'))
      .mockResolvedValueOnce(batchOf('pikachu'));
    renderTeam(fakeApi({ batch }));
    expect((await screen.findByRole('alert')).textContent).toContain('Upstream responded with 503');
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('link', { name: /Pikachu/ })).toBeTruthy();
  });

  it('a member added in another tab is fetched', async () => {
    localStorage.setItem(TEAM_KEY, '[25]');
    const batch = vi.fn<ApiClient['batch']>().mockResolvedValueOnce(batchOf('pikachu')).mockResolvedValueOnce(batchOf('pikachu', 'eevee'));
    renderTeam(fakeApi({ batch }));
    await screen.findByRole('link', { name: /Pikachu/ });
    await act(async () => {
      localStorage.setItem(TEAM_KEY, '[25,133]');
      window.dispatchEvent(new StorageEvent('storage', { key: TEAM_KEY }));
    });
    expect(await screen.findByRole('link', { name: /Eevee/ })).toBeTruthy();
    expect(batch).toHaveBeenLastCalledWith([25, 133], expect.anything());
  });
});
