import { useCallback, useEffect, useState } from 'react';

/**
 * Small lists the demo keeps in this browser (review comments, sign-offs, agenda proposals).
 * Every component using the same name sees the same list, and Reset the demo clears them all.
 */
export const DEMO_EXTRA_PREFIX = 'minutes-demo-extra:';
const EVENT = 'minutes-demo-extra';

function read<T>(name: string, seed: () => T[]): T[] {
  try {
    const raw = localStorage.getItem(DEMO_EXTRA_PREFIX + name);
    if (raw) return JSON.parse(raw) as T[];
  } catch {
    /* Unreadable: start from the sample. */
  }
  return seed();
}
export function useDemoList<T>(name: string, seed: () => T[], enabled: boolean): [T[], (update: (all: T[]) => T[]) => void] {
  const [items, setItems] = useState<T[]>(() => (enabled ? seed() : []));
  useEffect(() => {
    if (!enabled) return;
    setItems(read(name, seed));
    const sync = (event: Event) => {
      if (!(event instanceof CustomEvent) || event.detail === name || event.detail === '*') setItems(read(name, seed));
    };
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
    // The seed is stable for a given list name.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, name]);
  const update = useCallback(
    (change: (all: T[]) => T[]) => {
      const next = change(read(name, seed));
      try {
        localStorage.setItem(DEMO_EXTRA_PREFIX + name, JSON.stringify(next));
      } catch {
        /* Storage unavailable: this visit still shows the change. */
      }
      setItems(next);
      window.dispatchEvent(new CustomEvent(EVENT, { detail: name }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [name]
  );
  return [items, update];
}
/** Used by Reset the demo. */
export function clearDemoExtras() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(DEMO_EXTRA_PREFIX)) localStorage.removeItem(key);
  } catch {
    /* Nothing stored. */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: '*' }));
}
