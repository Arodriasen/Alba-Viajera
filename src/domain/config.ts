/**
 * Datos del viaje que se pueden cambiar desde la app (Ajustes del viaje) y se comparten entre los
 * dos móviles. Se guardan como JSON en `ajustes` (id 'viaje'); lo que falte sale de los valores por defecto.
 */

import { IDIOMAS } from './idiomas';
import { fecha, hora, texto } from './lectura';
import { leerListas, type Lista } from './listas';
import { leerJapon, type IdParque, type Modulos, type ParqueConfig } from './modulos';
import { PLANTILLA_JAPON_2027 } from './plantillas';
import { leerViajeros, type Viajero } from './viajeros';
import { apartadosPorDefecto, idiomaDelPais, TODOS_LOS_APARTADOS, zonaValida, type Apartado } from './viajes';

export type Fecha = string;
export type { IdParque, ParqueConfig };

export interface CiudadConfig {
  nombre: string;
  kanji: string;
  color: string;
  /** Dónde está (para el tiempo). Si falta, se busca por el nombre. */
  lat?: number;
  lon?: number;
  /** Prefectura en japonés (para saber si un terremoto se ha notado allí). */
  pref?: string;
  /** Zona de la JMA para sus avisos (class10, p. ej. 130010 = Tokio). */
  zona?: string;
}

export interface InfoVuelo {
  /** "IB 6801" */
  numero: string;
  aerolinea: string;
  terminal: string;
}

export interface ConfigViaje {
  /** "Japón", "Roma"… Si el viaje no tiene nombre propio, la app dice "Alba en …". */
  destino: string;
  /** Nombre que le ponéis al viaje ("Luna de miel", "Roma con los abuelos"…). Vacío = "Alba en {destino}". */
  nombre: string;
  /** País (ISO alfa-2): decide qué apartados se pueden elegir y dónde se buscan las ciudades. */
  pais: string;
  /** Moneda del destino (ISO 4217); los totales van siempre en euros. */
  moneda: string;
  /** Hora del destino (IANA). */
  zona: string;
  /** Hora de casa: la del vuelo de ida (sale del país y la ciudad de salida). */
  zonaOrigen: string;
  /** De dónde se sale (y adonde se vuelve). */
  salida: { pais: string; ciudad: string };
  /** Frases útiles: de vuestro idioma (ISO 639-1) al de allí. */
  idiomaOrigen: string;
  idiomaDestino: string;
  /** Lo grande de la portada (kanji, bandera…). */
  simbolo: string;
  color: string;
  /** Qué partes de la app tiene este viaje. */
  apartados: Apartado[];
  /** Apartados propios: listas con precio (equipaje, compras…). Sus elementos van en su tabla. */
  listas: Lista[];
  /** Quién viaja (nombre y, para los parques, altura). */
  viajeros: Viajero[];
  /** Día de salida (vuelo de ida, hora de casa). */
  inicio: Fecha;
  /** Día de llegada a casa. */
  fin: Fecha;
  horaSalida: string;
  /** Vuelo de vuelta (hora del destino). */
  vueltaFecha: Fecha;
  horaVuelta: string;
  /** Datos de los vuelos (todo opcional: vacío = no se enseña). */
  vuelos: {
    ida: InfoVuelo;
    vuelta: InfoVuelo;
    /** Cuántas horas antes de cada vuelo se abre la facturación online (la tarjeta del vuelo sale en Hoy desde entonces). */
    facturacionHoras: number;
  };
  /** Lo que solo vale en algunos países (hoy, Japón: JR Pass y parques). */
  modulos: Modulos;
  ciudades: CiudadConfig[];
}

const COLOR = /^#[0-9a-f]{6}$/i;

const idiomaValido = (v: unknown) => (typeof v === 'string' && IDIOMAS.some((i) => i.codigo === v) ? v : undefined);
function leerSalida(v: unknown): ConfigViaje['salida'] {
  const s = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const pais = typeof s.pais === 'string' && /^[A-Z]{2}$/.test(s.pais) ? s.pais : 'ES';
  const ciudad = typeof s.ciudad === 'string' && s.ciudad.trim() ? s.ciudad.trim().slice(0, 100) : 'Madrid';
  return { pais, ciudad };
}

/** ¿Tiene este viaje ese apartado? */
export const tiene = (c: ConfigViaje, a: Apartado) => c.apartados.includes(a);

function leerVuelos(v: unknown): ConfigViaje['vuelos'] {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const h = o.facturacionHoras;
  return {
    ida: leerVuelo(o.ida),
    vuelta: leerVuelo(o.vuelta),
    facturacionHoras: typeof h === 'number' && Number.isFinite(h) && h >= 1 && h <= 168 ? Math.round(h) : 24,
  };
}

function leerVuelo(v: unknown): InfoVuelo {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const t = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
  return { numero: t(o.numero, 12), aerolinea: t(o.aerolinea, 60), terminal: t(o.terminal, 30) };
}

/**
 * Lee el JSON guardado sin fiarse de él: lo que no valga se cambia por el valor por defecto. `alturaLegada` es la altura
 * del ajuste suelto de antes de existir los viajeros: solo se usa si el viaje aún no tiene su lista.
 */
export function leerConfig(json: string | undefined, alturaLegada?: number): ConfigViaje {
  let v: Record<string, unknown> = {};
  try {
    const p = JSON.parse(json ?? '{}');
    if (p && typeof p === 'object') v = p as Record<string, unknown>;
  } catch {
    // JSON roto: valores por defecto.
  }
  const d = PLANTILLA_JAPON_2027;
  const ciudades = Array.isArray(v.ciudades)
    ? (v.ciudades as Record<string, unknown>[])
        .filter((c) => c && typeof c.nombre === 'string' && c.nombre.trim())
        .map((c) => {
          const nombre = String(c.nombre).trim();
          // Las ciudades de siempre conservan su posición aunque se guardaran antes de existir este dato.
          const base = d.ciudades.find((x) => x.nombre === nombre);
          const num = (v: unknown, def?: number) => (typeof v === 'number' && Number.isFinite(v) ? v : def);
          const cad = (v: unknown, def?: string) => (typeof v === 'string' && v ? v : def);
          return {
            nombre,
            kanji: texto(c.kanji, '旅').trim() || '旅',
            color: typeof c.color === 'string' && COLOR.test(c.color) ? c.color : '#c73e2f',
            lat: num(c.lat, base?.lat),
            lon: num(c.lon, base?.lon),
            pref: cad(c.pref, base?.pref),
            zona: cad(c.zona, base?.zona),
          };
        })
    : d.ciudades;
  const inicio = fecha(v.inicio, d.inicio);
  const fin = fecha(v.fin, d.fin);
  const pais = typeof v.pais === 'string' && /^[A-Z]{2}$/.test(v.pais) ? v.pais : d.pais;
  const zona = (z: unknown, def: string) => (typeof z === 'string' && zonaValida(z) ? z : def);
  return {
    destino: texto(v.destino, d.destino).trim() || d.destino,
    nombre: texto(v.nombre, '').trim().slice(0, 60),
    pais,
    moneda: typeof v.moneda === 'string' && /^[A-Z]{3}$/.test(v.moneda) ? v.moneda : d.moneda,
    zona: zona(v.zona, d.zona),
    zonaOrigen: zona(v.zonaOrigen, d.zonaOrigen),
    salida: leerSalida(v.salida),
    idiomaOrigen: idiomaValido(v.idiomaOrigen) ?? 'es',
    idiomaDestino: idiomaValido(v.idiomaDestino) ?? idiomaDelPais(pais),
    simbolo: texto(v.simbolo, d.simbolo).trim().slice(0, 8) || d.simbolo,
    color: typeof v.color === 'string' && COLOR.test(v.color) ? v.color : d.color,
    apartados: Array.isArray(v.apartados)
      ? TODOS_LOS_APARTADOS.filter((a) => (v.apartados as unknown[]).includes(a))
      : 'destino' in v
        ? apartadosPorDefecto(pais)
        : d.apartados,
    listas: leerListas(v.listas),
    viajeros: leerViajeros(v.viajeros, alturaLegada),
    inicio,
    fin: fin >= inicio ? fin : inicio,
    horaSalida: hora(v.horaSalida, d.horaSalida),
    vueltaFecha: fecha(v.vueltaFecha, d.vueltaFecha),
    horaVuelta: hora(v.horaVuelta, d.horaVuelta),
    vuelos: leerVuelos(v.vuelos),
    modulos: { japon: leerJapon(v, d.modulos.japon) },
    ciudades,
  };
}

/**
 * El JSON que se guarda. Mientras haya móviles sin actualizar, el módulo de Japón se escribe también suelto en la raíz
 * (`jrPass` y `parques`, donde lo leen las versiones de antes de los módulos); `leerConfig` prefiere `modulos`.
 */
export function serializarConfig(c: ConfigViaje): string {
  return JSON.stringify({ ...c, jrPass: c.modulos.japon.jrPass, parques: c.modulos.japon.parques });
}
