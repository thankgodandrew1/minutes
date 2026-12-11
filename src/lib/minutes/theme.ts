/**
 * Light or dark: a choice saved on this device, or follow the device. A first visit is light. The page
 * reads the choice before its first paint (THEME_BOOT), so it never flashes the wrong theme.
 */
export const THEME_KEY = 'minutes-pref-theme';
export const THEMES = ['system', 'light', 'dark'] as const;
export type ThemeChoice = (typeof THEMES)[number];
export const DEFAULT_THEME: ThemeChoice = 'light';
export const isTheme = (value: unknown): value is ThemeChoice => (THEMES as readonly unknown[]).includes(value);

export const resolveTheme = (choice: ThemeChoice, systemDark: boolean): 'light' | 'dark' =>
  choice === 'dark' || (choice === 'system' && systemDark) ? 'dark' : 'light';

export function readTheme(): ThemeChoice {
  try {
    const saved = JSON.parse(localStorage.getItem(THEME_KEY) || 'null');
    return isTheme(saved) ? saved : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}
export function applyTheme(choice = readTheme()) {
  const theme = resolveTheme(choice, window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', theme);
  return theme;
}

/** Inlined into every page's <head>: the same rule as applyTheme, before anything is drawn. */
export const THEME_BOOT = `(function(){var c=null,dark=false;try{c=JSON.parse(localStorage.getItem(${JSON.stringify(
  THEME_KEY
)}))}catch(e){}try{dark=c==='dark'||(c==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches)}catch(e){}document.documentElement.setAttribute('data-theme',dark?'dark':'light')})();`;
