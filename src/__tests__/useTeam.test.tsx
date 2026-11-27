// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseTeam, TEAM_KEY, useTeam } from '../hooks/useTeam';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('parseTeam', () => {
  it.each([
    [null, []],
    ['', []],
    ['not json', []],
    ['{"a":1}', []],
    ['[1, "2", -3, 4.5, 0, 7, 7, null]', [1, 7]],
    ['[1,2,3,4,5,6,7,8]', [1, 2, 3, 4, 5, 6]],
  ])('%j → %j', (raw, expected) => {
    expect(parseTeam(raw)).toEqual(expected);
  });
});

describe('useTeam', () => {
  it('adds and removes ids and persists them to localStorage', () => {
    const { result } = renderHook(() => useTeam());
    expect(result.current.ids).toEqual([]);
    act(() => result.current.add(25));
    act(() => result.current.add(1));
    act(() => result.current.add(25)); // no duplicates
    expect(result.current.ids).toEqual([25, 1]);
    expect(localStorage.getItem(TEAM_KEY)).toBe('[25,1]');
    act(() => result.current.remove(25));
    expect(result.current.ids).toEqual([1]);
  });

  it('caps the team at 6', () => {
    localStorage.setItem(TEAM_KEY, '[1,2,3,4,5,6]');
    const { result } = renderHook(() => useTeam());
    expect(result.current.isFull).toBe(true);
    act(() => result.current.add(7));
    expect(result.current.ids).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('ignores corrupt storage', () => {
    localStorage.setItem(TEAM_KEY, '{broken');
    expect(renderHook(() => useTeam()).result.current.ids).toEqual([]);
  });

  it('returns the same array reference while storage is unchanged (no render loop)', () => {
    localStorage.setItem(TEAM_KEY, '[4]');
    const { result, rerender } = renderHook(() => useTeam());
    const first = result.current.ids;
    rerender();
    rerender();
    expect(result.current.ids).toBe(first);
  });

  it('picks up changes made in another tab (storage event)', () => {
    const { result } = renderHook(() => useTeam());
    act(() => {
      localStorage.setItem(TEAM_KEY, '[133]');
      window.dispatchEvent(new StorageEvent('storage', { key: TEAM_KEY }));
    });
    expect(result.current.ids).toEqual([133]);
  });

  it('uses an empty team on the server', () => {
    localStorage.setItem(TEAM_KEY, '[25]');
    function Probe() {
      return <span>{useTeam().ids.length}</span>;
    }
    expect(renderToString(<Probe />)).toBe('<span>0</span>');
  });
});
