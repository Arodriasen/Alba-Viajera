/**
 * Dónde estáis cada día del viaje para las alertas de Japón (TypeScript puro; lo usan el Worker y la app):
 * la ciudad escrita en el día o la del hotel de esa noche, y la de anoche (el día de cambio de ciudad cuentan las dos).
 * Para avisar hace falta saber la prefectura de la ciudad (`pref`); la zona exacta de la JMA (`zona`) es opcional: sin ella,
 * las alertas meteorológicas son las de toda la prefectura.
 */

import type { CiudadConfig, ConfigViaje } from './config';
import { alojamientoDeLaNoche, ciudadDelDia, sumarDias, type Alojamiento } from './viaje';

/** Oficina de la JMA de cada prefectura (de bosai/common/const/area.json). Hokkaido y Okinawa: la principal. */
export const OFICINAS_JMA: Record<string, string> = {
  北海道: '016000', 青森県: '020000', 岩手県: '030000', 宮城県: '040000', 秋田県: '050000', 山形県: '060000', 福島県: '070000',
  茨城県: '080000', 栃木県: '090000', 群馬県: '100000', 埼玉県: '110000', 千葉県: '120000', 東京都: '130000', 神奈川県: '140000',
  新潟県: '150000', 富山県: '160000', 石川県: '170000', 福井県: '180000', 山梨県: '190000', 長野県: '200000', 岐阜県: '210000',
  静岡県: '220000', 愛知県: '230000', 三重県: '240000', 滋賀県: '250000', 京都府: '260000', 大阪府: '270000', 兵庫県: '280000',
  奈良県: '290000', 和歌山県: '300000', 鳥取県: '310000', 島根県: '320000', 岡山県: '330000', 広島県: '340000', 山口県: '350000',
  徳島県: '360000', 香川県: '370000', 愛媛県: '380000', 高知県: '390000', 福岡県: '400000', 佐賀県: '410000', 長崎県: '420000',
  熊本県: '430000', 大分県: '440000', 宮崎県: '450000', 鹿児島県: '460100', 沖縄県: '471000',
};

/** Mismo nombre de ciudad sin mirar mayúsculas, acentos ni lo de entre paréntesis («Naha (Okinawa)» = «naha»). */
export function mismaCiudad(a: string, b: string): boolean {
  const n = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/\([^)]*\)/g, '')
      .trim()
      .toLowerCase();
  return n(a) === n(b);
}

/** Las ciudades de un día (sin repetir) y, si está en Ajustes → Ciudades, su configuración. */
export function ciudadesDeLaFecha(config: ConfigViaje, fecha: string, ciudadDia: string | undefined, alojamientos: Alojamiento[]): { nombre: string; ciudad?: CiudadConfig }[] {
  const nombres = [
    ciudadDelDia(fecha, { ciudad: ciudadDia }, alojamientos),
    alojamientoDeLaNoche(alojamientos, fecha)?.ciudad,
    alojamientoDeLaNoche(alojamientos, sumarDias(fecha, -1))?.ciudad,
  ].filter((n): n is string => !!n?.trim());
  const unicos: string[] = [];
  for (const n of nombres) if (!unicos.some((u) => mismaCiudad(u, n))) unicos.push(n.trim());
  return unicos.map((nombre) => ({ nombre, ciudad: config.ciudades.find((c) => mismaCiudad(c.nombre, nombre)) }));
}

export interface LugarAlertas {
  ciudad: string;
  /** Prefectura en japonés ('東京都'). */
  pref: string;
  /** Oficina de la JMA ('130000'). */
  oficina: string;
  /** Zona exacta de la JMA (class10, '130010'), si se sabe. */
  zona?: string;
}

export function lugarDeAlertas(c: CiudadConfig): LugarAlertas | undefined {
  if (!c.pref) return undefined;
  const oficina = OFICINAS_JMA[c.pref] ?? (c.zona ? `${c.zona.slice(0, 2)}0000` : undefined);
  return oficina ? { ciudad: c.nombre, pref: c.pref, oficina, zona: c.zona } : undefined;
}

/** ¿Es un día del viaje a Japón (cuando hay alertas)? */
export const conAlertas = (config: ConfigViaje, fecha: string) => config.pais === 'JP' && fecha >= config.inicio && fecha <= config.fin;

/** Dónde avisar un día del viaje (vacío fuera del viaje o si no es en Japón). */
export function lugaresDeAlertas(config: ConfigViaje, fecha: string, ciudadDia: string | undefined, alojamientos: Alojamiento[]): LugarAlertas[] {
  if (!conAlertas(config, fecha)) return [];
  return ciudadesDeLaFecha(config, fecha, ciudadDia, alojamientos).flatMap(({ ciudad }) => {
    const l = ciudad && lugarDeAlertas(ciudad);
    return l ? [l] : [];
  });
}

/** Las ciudades de ese día de las que no se sabe la prefectura (allí no habría alertas). */
export function ciudadesSinAlertas(config: ConfigViaje, fecha: string, ciudadDia: string | undefined, alojamientos: Alojamiento[]): string[] {
  if (!conAlertas(config, fecha)) return [];
  return ciudadesDeLaFecha(config, fecha, ciudadDia, alojamientos)
    .filter(({ ciudad }) => !ciudad || !lugarDeAlertas(ciudad))
    .map(({ nombre }) => nombre);
}
