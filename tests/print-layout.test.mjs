import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import postcss from 'postcss';

const root = postcss.parse(readFileSync(new URL('../src/styles/minutes.css', import.meta.url), 'utf8'));

/** Rules matching `select`, with the media query each sits in ('' for none). */
function rules(select) {
  const found = [];
  root.walkRules((rule) => {
    if (!rule.selectors.some(select)) return;
    const media = rule.parent?.type === 'atrule' && rule.parent.name === 'media' ? rule.parent.params : '';
    found.push({ rule, media, decl: (prop) => rule.nodes.find((node) => node.type === 'decl' && node.prop === prop)?.value });
  });
  return found;
}

test('printing a page keeps its content, and drops only the navigation around it', () => {
  const hidden = rules((sel) => /\.mn-main-shell\b/.test(sel)).filter((r) => r.media === 'print' && /none/.test(r.decl('display') || ''));
  for (const { rule } of hidden) {
    for (const sel of rule.selectors.filter((s) => /\.mn-main-shell\b/.test(s))) {
      assert.match(sel, /:has\(> \.mn-overlay\)/, `${sel} hides the page only while a dialog is open`);
    }
  }
  const printHidden = rules(() => true)
    .filter((r) => r.media === 'print' && /none/.test(r.decl('display') || ''))
    .flatMap((r) => r.rule.selectors);
  for (const chrome of ['.mn-sidebar', '.mn-topbar', '.mn-demo-banner']) assert.ok(printHidden.includes(chrome), `${chrome} is left off paper`);
  const main = rules((sel) => sel === '.mn-main').find((r) => r.media === 'print');
  assert.equal(main?.decl('print-color-adjust'), 'exact', 'charts keep their colours on paper');
});

test('the sidebar scrolls whenever it is taller than the window, at any zoom', () => {
  const base = rules((sel) => sel === '.mn-sidebar').find((r) => r.media === '');
  assert.equal(base?.decl('overflow-y'), 'auto');
});

test('the meetings heatmap lines up for any number of months, on wide and narrow screens', () => {
  const grids = rules((sel) => sel === '.mn-heatmap').map((r) => r.decl('grid-template-columns')).filter(Boolean);
  assert.ok(grids.length >= 2, 'a wide and a narrow layout');
  for (const columns of grids) assert.match(columns, /repeat\(var\(--mn-heat-months, 6\)/, columns);
  const narrowHidden = rules((sel) => sel === '.mn-heatmap-last').filter((r) => r.media && r.decl('display') === 'none');
  assert.equal(narrowHidden.length, 1, 'the Last meeting heading goes when its column does');
  const view = readFileSync(new URL('../src/components/minutes/InsightsView.tsx', import.meta.url), 'utf8');
  assert.match(view, /'--mn-heat-months': months\.length/);
  assert.match(view, /className="mn-heatmap-month mn-heatmap-last"/);
});
