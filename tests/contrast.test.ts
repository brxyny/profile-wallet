// B-01: los pares texto/fondo de los tokens cumplen WCAG 2.2 AA (≥ 4.5:1) en claro y oscuro.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { accentPalette } from '../src/modules/profiles/appearance.ts';

// Normaliza comillas: el formateador puede usar ' o " en los selectores.
const css = readFileSync(new URL('../src/web/styles/tokens.css', import.meta.url), 'utf8').replace(/"/g, "'");
const HEX = /--([\w-]+):\s*(#[0-9a-f]{3,6})\b/gi;

function block(selectorStart: string): Record<string, string> {
  const i = css.indexOf(selectorStart);
  assert.ok(i >= 0, selectorStart);
  const body = css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i));
  return Object.fromEntries([...body.matchAll(HEX)].map((m) => [m[1]!, m[2]!]));
}
function lum(hex: string): number {
  const h = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function ratio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

const light = block(':root {');
const dark = block("[data-theme='dark'] {");
const PAIRS: [string, string][] = [
  ['ink', 'paper'],
  ['ink-2', 'paper'],
  ['ink-3', 'paper'],
  ['ink-3', 'surface'],
  ['ink-3', 'surface-2'],
  ['accent', 'paper'],
  ['accent', 'surface'],
  ['accent-ink', 'accent'],
  ['accent-soft-ink', 'accent-soft'],
  ['success', 'success-soft'],
  ['warning', 'warning-soft'],
  ['danger', 'danger-soft'],
  ['danger', 'surface'],
  ['info', 'info-soft'],
  ['demo', 'demo-soft'],
  ['focus', 'paper'],
];

for (const [name, theme] of [
  ['claro', light],
  ['oscuro', dark],
] as const) {
  test(`contraste AA en modo ${name}`, () => {
    const fails = PAIRS.map(([fg, bg]) => `${fg}/${bg}=${ratio(theme[fg]!, theme[bg]!).toFixed(2)}`).filter(
      (s) => Number(s.split('=')[1]) < 4.5,
    );
    assert.deepEqual(fails, []);
    const { soft, softInk } = accentPalette('#2a5fde', theme === dark);
    assert.ok(ratio(softInk, soft) >= 4.5);
    assert.doesNotMatch(softInk, /^#([0-9a-f]{2})\1\1$/);
  });
}

test('contraste AA de los 6 temas del perfil (claro y oscuro)', () => {
  const fails: string[] = [];
  for (const m of css.matchAll(/^[^\n{]*\[data-preset='(\w+)'\][^{\n]*\{([^}]+)\}/gm)) {
    const vars = Object.fromEntries([...m[2]!.matchAll(HEX)].map((x) => [x[1]!, x[2]!]));
    const isDark = m[0].includes("data-theme='dark'") || m[0].includes(':root:not(');
    const bg = isDark ? dark : light;
    const checks: [string, string, string][] = [
      ['accent-ink/accent', vars['accent-ink']!, vars.accent!],
      ['accent-soft-ink/accent-soft', vars['accent-soft-ink']!, vars['accent-soft']!],
      ['accent/surface', vars.accent!, bg.surface!],
    ];
    for (const [label, a, b] of checks) {
      const r = ratio(a, b);
      if (r < 4.5) fails.push(`${m[1]} ${isDark ? 'oscuro' : 'claro'} ${label}=${r.toFixed(2)}`);
    }
  }
  assert.deepEqual([...new Set(fails)], []);
});
