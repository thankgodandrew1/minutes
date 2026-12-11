import { useSyncExternalStore } from 'react';
import { FiMoon, FiSun } from 'react-icons/fi';
import { DEFAULT_THEME, type ThemeChoice } from '@/lib/minutes/theme';
import { LOCAL_PREFS, useLocalPref } from './localPrefs';

// What the page is showing right now, whatever set it: this button, Display, the device or another tab.
const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
};
const showingDark = () => document.documentElement.getAttribute('data-theme') === 'dark';

/** One tap between light and dark. Picking Device again is in Profile → Display. */
export default function ThemeToggle() {
  const [, setTheme] = useLocalPref<ThemeChoice>(LOCAL_PREFS.theme, DEFAULT_THEME);
  const dark = useSyncExternalStore(subscribe, showingDark, () => false);
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <button type="button" className="mn-icon-button mn-theme-toggle" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={label} title={label}>
      {dark ? <FiSun aria-hidden="true" /> : <FiMoon aria-hidden="true" />}
    </button>
  );
}
