import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DEFAULT_THEME, THEME_BOOT, THEME_KEY, THEMES, isTheme, resolveTheme } from '../src/lib/minutes/theme.ts';

const css = readFileSync(new URL('../src/styles/minutes.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/** The declarations of the first rule whose selector is exactly `selector`, as a name → value map. */
function block(selector) {
  const start = css.indexOf(`${selector} {\n`);
  assert.ok(start >= 0, `${selector} block exists`);
  const body = css.slice(start + selector.length + 2, css.indexOf('\n}', start));
  return new Map([...body.matchAll(/(--mn-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const DARK = ":root[data-theme='dark']:not(:has(.mn-legacy, .op-shell, .op-entry))";
const light = block(':root');
const dark = block(`  ${DARK}`);

test('a first visit is light; a saved choice wins; Device follows the system', () => {
  assert.equal(DEFAULT_THEME, 'light');
  assert.deepEqual([...THEMES], ['system', 'light', 'dark']);
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
  assert.ok(isTheme('dark'));
  assert.ok(!isTheme('Dark') && !isTheme(null) && !isTheme(1));
});

test('the script that runs before first paint picks the same theme as the app', () => {
  const run = (stored, systemDark, { storageThrows = false } = {}) => {
    let theme;
    const context = {
      document: { documentElement: { setAttribute: (name, value) => name === 'data-theme' && (theme = value) } },
      localStorage: {
        getItem: (key) => {
          if (storageThrows) throw new Error('blocked');
          return key === THEME_KEY ? stored : null;
        },
      },
      window: { matchMedia: () => ({ matches: systemDark }) },
    };
    vm.runInNewContext(THEME_BOOT, context);
    return theme;
  };
  for (const choice of THEMES) {
    for (const systemDark of [true, false]) {
      assert.equal(run(JSON.stringify(choice), systemDark), resolveTheme(choice, systemDark), `${choice}, system dark ${systemDark}`);
    }
  }
  assert.equal(run(null, true), 'light', 'a first visit is light, even on a dark phone');
  // Anything unreadable counts as the default, exactly as readTheme does, so the app never flips after loading.
  assert.equal(run('not json', true), 'light');
  assert.equal(run('"blue"', true), 'light');
  assert.equal(run(null, true, { storageThrows: true }), 'light');
});

test('every colour role has a light and a dark value', () => {
  assert.ok(light.size > 60, 'the light roles were read');
  assert.deepEqual([...dark.keys()].sort(), [...light.keys()].sort());
  for (const [name, value] of dark) assert.match(value, /^#[0-9a-f]{6}$/, `${name} is a plain colour`);
  for (const [name, value] of light) assert.match(value, /^#[0-9a-f]{6}$/, `${name} is a plain colour`);
});

test('dark applies on screen only, and not to the older pages or the operator console', () => {
  const darkAt = css.indexOf(DARK);
  const screenAt = css.lastIndexOf('@media screen {', darkAt);
  assert.ok(screenAt >= 0 && !css.slice(screenAt, darkAt).includes('\n}'), 'the dark values sit inside @media screen, so printing stays light');
  assert.match(css, /:root \{\n {2}color-scheme: light;/);
  assert.match(css, / {4}color-scheme: dark;/);
});

test('every colour role the stylesheet uses is defined', () => {
  const defined = new Set([...css.matchAll(/(--mn-[\w-]+)\s*:/g)].map((m) => m[1]));
  const missing = new Set();
  for (const m of css.matchAll(/var\((--mn-[\w-]+)\s*(,)?/g)) if (!defined.has(m[1]) && !m[2]) missing.add(m[1]);
  assert.deepEqual([...missing], []);
});

test('the meetings heatmap gets stronger with more meetings in both themes', () => {
  const lightness = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const steps = (roles) => [1, 2, 3, 4].map((n) => lightness(roles.get(`--mn-heat-${n}`)));
  const [l, d] = [steps(light), steps(dark)];
  for (let i = 1; i < 4; i += 1) {
    assert.ok(l[i] < l[i - 1], 'on a light page, more meetings is darker');
    assert.ok(d[i] > d[i - 1], 'on a dark page, more meetings is brighter');
  }
});
