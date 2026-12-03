import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { EN } from '@/domain/traducciones/en';

// ── Cobertura: todo `t('…')` del código tiene su inglés, y el inglés no guarda textos que ya no existen ──────────────

function ficheros(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === 'traducciones' ? [] : ficheros(p);
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}

const LITERAL = String.raw`(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")`;
const RE_T = new RegExp(String.raw`(?<![\w.$])tx?\(\s*${LITERAL}`, 'g');
const RE_TN = new RegExp(String.raw`(?<![\w.$])tn\(\s*[^,()]+,\s*${LITERAL}\s*,\s*${LITERAL}`, 'g');
/** Fuera los comentarios (hablan de `t('…')` sin ser textos de la app). */
const sinComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
const desescapar = (s: string) => s.replace(/\\(['"\\])/g, '$1').replace(/\\n/g, '\n');

function clavesDelCodigo(): Map<string, string> {
  const claves = new Map<string, string>();
  for (const f of [...ficheros('src'), ...ficheros('server')]) {
    const s = sinComentarios(readFileSync(f, 'utf8'));
    for (const m of s.matchAll(RE_T)) claves.set(desescapar(m[1] ?? m[2]), f);
    for (const m of s.matchAll(RE_TN)) {
      claves.set(desescapar(m[1] ?? m[2]), f);
      claves.set(desescapar(m[3] ?? m[4]), f);
    }
  }
  return claves;
}

const huecos = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

describe('traducciones al inglés', () => {
  const claves = clavesDelCodigo();

  it('hay textos marcados con t()', () => {
    expect(claves.size).toBeGreaterThan(0);
  });

  it('todo texto marcado con t() tiene su traducción', () => {
    const faltan = [...claves].filter(([k]) => !(k in EN)).map(([k, f]) => `${f}: ${k}`);
    expect(faltan).toEqual([]);
  });

  it('no sobran traducciones de textos que ya no están en el código', () => {
    expect(Object.keys(EN).filter((k) => !claves.has(k))).toEqual([]);
  });

  it('la traducción lleva los mismos huecos {…} que el original y no está vacía', () => {
    const mal = Object.entries(EN).filter(([k, v]) => !v.trim() || huecos(k) !== huecos(v));
    expect(mal.map(([k]) => k)).toEqual([]);
  });
});
