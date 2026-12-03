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

/** Con quién se miran las alturas de los parques: el primero que tenga altura (o, si ninguno, el primero). */
export const viajeroDeParques = (viajeros: Viajero[]): Viajero | undefined => viajeros.find((v) => v.altura !== undefined) ?? viajeros[0];

/** "Parques con Alba" (o solo "Parques" si no hay viajeros). */
export const tituloParques = (viajeros: Viajero[]): string => {
  const v = viajeroDeParques(viajeros);
  return v ? t('Parques con {nombre}', { nombre: v.nombre }) : t('Parques');
};
