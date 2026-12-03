import { t } from './i18n';
/**
 * Quién viaja (TypeScript puro). Cada viaje tiene sus viajeros en `config.viajeros`; la altura es opcional y solo
 * la usan los parques (qué atracciones se pueden montar). Antes la app solo conocía a Alba: sigue siendo la de serie.
 */

export interface Viajero {
  id: string;
  nombre: string;
  /** cm. Solo para los parques; vacío = sin decir. */
  altura?: number;
}

export const ALTURA_ALBA_POR_DEFECTO = 87;
export const ALTURA_MIN = 50;
export const ALTURA_MAX = 200;

export const VIAJEROS_POR_DEFECTO: Viajero[] = [{ id: 'alba', nombre: 'Alba', altura: ALTURA_ALBA_POR_DEFECTO }];

export const alturaValida = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= ALTURA_MIN && v <= ALTURA_MAX;

export const nuevoViajeroId = () => `p${Math.random().toString(36).slice(2, 8)}`;

/**
 * Lee los viajeros guardados sin fiarse de ellos. Sin lista guardada (viajes de antes de esto) sale Alba, con la altura
 * que se hubiera guardado en el ajuste suelto de entonces (`alturaLegada`).
 */
export function leerViajeros(v: unknown, alturaLegada?: number): Viajero[] {
  if (!Array.isArray(v)) {
    return [{ ...VIAJEROS_POR_DEFECTO[0], altura: alturaValida(alturaLegada) ? Math.round(alturaLegada) : ALTURA_ALBA_POR_DEFECTO }];
  }
  const usados = new Set<string>();
  const salida: Viajero[] = [];
  for (const x of v as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object' || typeof x.nombre !== 'string' || !x.nombre.trim()) continue;
    let id = typeof x.id === 'string' && x.id.trim() ? x.id.trim().slice(0, 40) : nuevoViajeroId();
    while (usados.has(id)) id = nuevoViajeroId();
    usados.add(id);
    salida.push({ id, nombre: x.nombre.trim().slice(0, 40), ...(alturaValida(x.altura) ? { altura: Math.round(x.altura) } : {}) });
  }
  return salida;
}

/** Quienes cuentan en los parques: todos los que tienen altura, adultos y niños por igual, en el orden de la lista. */
export const medidos = (viajeros: Viajero[]): { id: string; nombre: string; altura: number }[] =>
  viajeros.flatMap((v) => (v.altura !== undefined ? [{ id: v.id, nombre: v.nombre, altura: v.altura }] : []));

/** "Parques con Alba", "Parques con Alba y Leo", "Parques en familia" (3 o más) o "Parques" (nadie con altura). */
export const tituloParques = (viajeros: Viajero[]): string => {
  const m = medidos(viajeros);
  if (m.length === 1) return t('Parques con {nombre}', { nombre: m[0].nombre });
  if (m.length === 2) return t('Parques con {a} y {b}', { a: m[0].nombre, b: m[1].nombre });
  return m.length ? t('Parques en familia') : t('Parques');
};
