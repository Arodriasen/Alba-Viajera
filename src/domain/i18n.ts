/**
 * Idiomas de la interfaz (TypeScript puro). Español (principal) e inglés. Los textos se escriben en español en el código y
 * se envuelven en `t('Texto')`: en español salen tal cual; en inglés se busca en `traducciones/en.ts` y, si falta, sale el
 * español (nunca se rompe nada). Los huecos de los textos se escriben `{nombre}` y se rellenan con el segundo argumento.
 * El idioma es de cada móvil (no de cada viaje) y se cambia desde la interfaz; ver src/ui/idioma.tsx.
 */

import { EN } from './traducciones/en';

export type Idioma = 'es' | 'en';

export const IDIOMAS_APP: { codigo: Idioma; nombre: string }[] = [
  { codigo: 'es', nombre: 'Español' },
  { codigo: 'en', nombre: 'English' },
];

export const esIdioma = (v: unknown): v is Idioma => v === 'es' || v === 'en';

/** El guardado en este móvil; si no hay, el del navegador (inglés solo si el navegador va en inglés; si no, español). */
export function detectarIdioma(guardado: string | null | undefined, navegador?: string): Idioma {
  if (esIdioma(guardado)) return guardado;
  return navegador?.toLowerCase().startsWith('en') ? 'en' : 'es';
}

let actual: Idioma = 'es';
export const idiomaActual = (): Idioma => actual;
export const ponerIdioma = (i: Idioma) => {
  actual = i;
};

export type Valores = Record<string, string | number | undefined>;

const rellenar = (texto: string, valores?: Valores) =>
  valores ? texto.replace(/\{(\w+)\}/g, (hueco, k: string) => (valores[k] !== undefined ? String(valores[k]) : hueco)) : texto;

/** Traduce un texto escrito en español. La clave tiene que ser un literal (un test comprueba que todos tienen traducción). */
export function t(clave: string, valores?: Valores): string {
  return rellenar(actual === 'en' ? (EN[clave] ?? clave) : clave, valores);
}

/**
 * Marca un texto de una constante para traducirlo (devuelve el mismo texto en español). Quien lo enseña lo pasa por
 * `t(texto)`: así el test de cobertura ve la clave aunque el texto viva en una tabla.
 */
export const tx = (clave: string): string => clave;

/** Singular o plural según `n` (los dos textos llevan `{n}`). */
export function tn(n: number, uno: string, varios: string, valores?: Valores): string {
  return t(n === 1 ? uno : varios, { n, ...valores });
}

/** Código de idioma para `Intl` y `localeCompare`. */
export const locale = (): string => (actual === 'en' ? 'en-GB' : 'es-ES');
/** Lo que se pone en `<html lang>`. */
export const langHtml = (): string => actual;

/** Un formateador de `Intl` por idioma de la interfaz (se crea la primera vez y se reutiliza). */
export function porIdioma<T>(crear: (loc: string) => T): () => T {
  const cache = new Map<string, T>();
  return () => {
    const loc = locale();
    let f = cache.get(loc);
    if (!f) cache.set(loc, (f = crear(loc)));
    return f;
  };
}
