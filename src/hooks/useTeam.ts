import { useSyncExternalStore } from 'react';

export const TEAM_KEY = 'pokedex:team';
export const TEAM_MAX = 6;

const EMPTY: readonly number[] = Object.freeze([]);

/** Accept only a JSON array of positive ints; dedupe; cap at 6. Anything else → empty team. */
export function parseTeam(raw: string | null): readonly number[] {
  if (!raw) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return EMPTY;
    const ids = value.filter((v): v is number => Number.isSafeInteger(v) && v > 0);
    return [...new Set(ids)].slice(0, TEAM_MAX);
  } catch {
    return EMPTY;
  }
}

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(TEAM_KEY);
  } catch {
    return null; // storage disabled (e.g. privacy mode)
  }
}

// Cached snapshot: the same array reference until the stored string changes.
// A new array on every call would make useSyncExternalStore re-render forever.
let cachedRaw: string | null | undefined;
let cachedIds: readonly number[] = EMPTY;

function getSnapshot(): readonly number[] {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedIds = parseTeam(raw);
  }
  return cachedIds;
}

/** The server can't read localStorage: SSR and the hydration render see an empty team. */
const getServerSnapshot = () => EMPTY;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === TEAM_KEY || e.key === null) listener(); // changed in another tab
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function write(ids: readonly number[]) {
  try {
    window.localStorage.setItem(TEAM_KEY, JSON.stringify(ids));
  } catch {
    // quota exceeded / storage disabled: nothing to persist to
  }
  notify();
}

export const teamStore = {
  add(id: number) {
    const ids = getSnapshot();
    if (ids.includes(id) || ids.length >= TEAM_MAX) return;
    write([...ids, id]);
  },
  remove(...remove: number[]) {
    const ids = getSnapshot();
    const next = ids.filter((id) => !remove.includes(id));
    if (next.length !== ids.length) write(next);
  },
};

/** Team ids from localStorage (`pokedex:team`), hydration-safe. */
export function useTeam() {
  const ids = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { ids, add: teamStore.add, remove: teamStore.remove, isFull: ids.length >= TEAM_MAX };
}
