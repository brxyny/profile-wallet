// ADR-0018: ningún texto visible codificado y toda clave usada existe en el catálogo.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { has } from '../src/platform/i18n.ts';

const ROOT = fileURLToPath(new URL('../src/web/', import.meta.url));
// Herramientas internas (no son interfaz de producto).
const EXEMPT = [/^pages[\\/]diseno[\\/]/];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(astro|tsx)$/.test(n) ? [p] : [];
  });
}
const sources = files(ROOT)
  .map((p) => ({ rel: relative(ROOT, p), src: readFileSync(p, 'utf8') }))
  .filter((f) => !EXEMPT.some((re) => re.test(f.rel)));

test('las claves literales usadas con t() existen', () => {
  const missing: string[] = [];
  for (const { rel, src } of sources) {
    for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) {
      const key = m[1]!;
      if (!has(key) && !has(`${key}_other`)) missing.push(`${rel}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('no hay texto visible codificado en componentes', () => {
  const offenders: string[] = [];
  for (const { rel, src } of sources) {
    // Quita frontmatter, estilos, scripts y comentarios.
    const body = src
      .replace(/^---[\s\S]*?\n---/m, '')
      .replace(/<style[\s\S]*?<\/style>/g, '')
      .replace(/<script[\s\S]*?<\/script>/g, '')
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/<!--[\s\S]*?-->/g, '');
    // `(?<!=)`: el `>` de una flecha (`=> Promise<…>`) no cierra ninguna etiqueta.
    for (const m of body.matchAll(/(?<!=)>\s*([^<>{}\n]*[A-Za-zÁÉÍÓÚáéíóúÑñ¿¡]{3,}[^<>{}\n]*)</g)) {
      const text = m[1]!.trim();
      if (/^[\w.]+\s*\(/.test(text) || /=>|&&|\?\s|:\s|\)\s*$/.test(text)) continue; // código TS dentro de JSX
      offenders.push(`${rel}: "${text}"`);
    }
  }
  assert.deepEqual(offenders, []);
});
