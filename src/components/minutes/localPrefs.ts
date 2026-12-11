import { useCallback, useEffect, useState } from 'react';
import { THEME_KEY } from '@/lib/minutes/theme';

/**
 * Display choices kept on this device (theme, look-ahead tools, data saver, language).
 * Every component reading the same key stays in step when one of them changes it.
 */
export const LOCAL_PREF_EVENT = 'minutes-local-pref';
const EVENT = LOCAL_PREF_EVENT;
export const LOCAL_PREFS = {
  theme: THEME_KEY,
  foresightTools: 'minutes-pref-foresight-tools',
  dataSaver: 'minutes-pref-data-saver',
  language: 'minutes-pref-language',
  briefingWindow: 'minutes-pref-briefing-window',
} as const;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}
export function useLocalPref<T>(key: string, fallback: T): [T, (value: T) => void] {
  // The first render matches the server; the saved choice applies straight after.
  const [value, setValue] = useState<T>(fallback);
  useEffect(() => {
    setValue(read(key, fallback));
    const sync = (event: Event) => {
      if (event instanceof CustomEvent && event.detail === key) setValue(read(key, fallback));
    };
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
    // The fallback is a constant per key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const update = useCallback(
    (next: T) => {
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* Storage unavailable: the choice lasts for this visit. */
      }
      setValue(next);
      window.dispatchEvent(new CustomEvent(EVENT, { detail: key }));
    },
    [key]
  );
  return [value, update];
}
