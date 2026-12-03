/**
 * Apartados propios de un viaje (TypeScript puro): cada uno con SUS campos (texto, fecha, precio, archivo…), elegidos al
 * crearlo a partir de una base (Checklist, Compras, Entradas, Vuelos…) y cambiables cuando se quiera. La definición va en
 * los ajustes del viaje (`config.listas`); los elementos, en la tabla `elementos`.
 *
 * Los campos de la base «Compras» (la de siempre) siguen en sus columnas: precio mín./máx. (`_precio`), tienda (`_tienda`)
 * y ciudad (`_ciudad`). El resto de campos van en `valores` (JSON por id de campo). Quitar un campo no borra lo escrito.
 */

import { enMoneda, ICONOS_CATEGORIA } from './gastos';
import { locale, t, tx } from './i18n';
import { fechaCorta } from './viaje';
import { instanteEnZona } from './viajes';

export const ICONOS_LISTA = [...ICONOS_CATEGORIA, 'equipaje', 'lista'] as const;
export type IconoLista = (typeof ICONOS_LISTA)[number];

export const TIPOS_CAMPO = ['texto', 'textoLargo', 'numero', 'precio', 'rango', 'fecha', 'hora', 'enlace', 'siNo', 'opciones', 'archivo', 'ciudad'] as const;
export type TipoCampo = (typeof TIPOS_CAMPO)[number];

/** Nombre de cada tipo (para elegirlo al añadir un campo). */
export const NOMBRE_TIPO: Record<TipoCampo, string> = {
  texto: tx('Texto'),
  textoLargo: tx('Texto largo'),
  numero: tx('Número'),
  precio: tx('Precio'),
  rango: tx('Precio orientativo (mín.–máx.)'),
  fecha: tx('Fecha'),
  hora: tx('Hora'),
  enlace: tx('Enlace'),
  siNo: tx('Pregunta sí/no'),
  opciones: tx('Opciones'),
  archivo: tx('Foto o documento'),
  ciudad: tx('Ciudad'),
};

export interface CampoLista {
  id: string;
  nombre: string;
  tipo: TipoCampo;
  /** Solo en 'opciones'. */
  opciones?: string[];
  /** Solo en 'fecha': avisar en el móvil 3 días antes, 1 día antes y ese día (como las reservas). */
  avisar?: boolean;
}

export interface Lista {
  id: string;
  nombre: string;
  icono: IconoLista;
  color: string;
  campos: CampoLista[];
  /** Con casilla de «hecho» (una lista de vuelos, por ejemplo, no la necesita). */
  conHecho: boolean;
  /** 'fecha' = por el primer campo de fecha (y hora); 'manual' = como se van añadiendo. */
  orden: 'manual' | 'fecha';
}

export interface Importe {
  importe: number;
  moneda: string;
}
export type ValorCampo = string | number | boolean | Importe;

export interface Elemento {
  id: string;
  lista: string;
  nombre: string;
  hecho: boolean;
  notas?: string;
  /** Precio orientativo (mín. y máx.) en `moneda` (campo `_precio`). */
  precioMin?: number;
  precioMax?: number;
  moneda?: string;
  tienda?: string;
  ciudad?: string;
  /** El gasto apuntado al comprarlo. */
  gasto?: string;
  orden: number;
  /** Lo de los campos propios, por id de campo. */
  valores: Record<string, ValorCampo>;
}

// ───── Campos de las columnas de siempre ─────

export const CAMPO_PRECIO = '_precio';
export const CAMPO_TIENDA = '_tienda';
export const CAMPO_CIUDAD = '_ciudad';
/** Los tipos que solo pueden estar una vez (van en una columna fija). */
const ID_FIJO: Partial<Record<TipoCampo, string>> = { rango: CAMPO_PRECIO, ciudad: CAMPO_CIUDAD };

export const nuevaListaId = () => `l-${Math.random().toString(36).slice(2, 8)}`;
export const nuevoCampoId = () => `c-${Math.random().toString(36).slice(2, 8)}`;

/** Un campo nuevo de ese tipo (con su id fijo si va en columna). */
export function nuevoCampo(tipo: TipoCampo, nombre = t(NOMBRE_TIPO[tipo])): CampoLista {
  return { id: ID_FIJO[tipo] ?? nuevoCampoId(), nombre, tipo, ...(tipo === 'opciones' ? { opciones: [] } : {}), ...(tipo === 'fecha' ? { avisar: false } : {}) };
}

/** Los tipos que aún se pueden añadir a una lista (los de columna fija, una vez). */
export const tiposParaAnadir = (l: Lista): TipoCampo[] => TIPOS_CAMPO.filter((tp) => !ID_FIJO[tp] || !l.campos.some((c) => c.id === ID_FIJO[tp]));

// ───── Bases para crear un apartado ─────

export interface BaseLista {
  id: 'checklist' | 'compras' | 'entradas' | 'vuelos' | 'restaurantes' | 'blanco';
  nombre: string;
  icono: IconoLista;
  /** Los campos (nombre sin traducir: se traduce al crear el apartado). */
  campos: { tipo: TipoCampo; nombre: string; avisar?: boolean }[];
  conHecho: boolean;
  orden: Lista['orden'];
}

export const BASES_LISTA: BaseLista[] = [
  { id: 'checklist', nombre: tx('Checklist'), icono: 'lista', campos: [], conHecho: true, orden: 'manual' },
  {
    id: 'compras',
    nombre: tx('Compras'),
    icono: 'compras',
    campos: [
      { tipo: 'rango', nombre: tx('Precio orientativo') },
      { tipo: 'texto', nombre: tx('Dónde (tienda o sitio)') },
      { tipo: 'ciudad', nombre: tx('Ciudad') },
    ],
    conHecho: true,
    orden: 'manual',
  },
  {
    id: 'entradas',
    nombre: tx('Entradas'),
    icono: 'entradas',
    campos: [
      { tipo: 'fecha', nombre: tx('Día') },
      { tipo: 'hora', nombre: tx('Hora') },
      { tipo: 'precio', nombre: tx('Precio') },
      { tipo: 'texto', nombre: tx('Localizador') },
      { tipo: 'enlace', nombre: tx('Enlace') },
      { tipo: 'archivo', nombre: tx('Entrada (QR)') },
    ],
    conHecho: true,
    orden: 'fecha',
  },
  {
    id: 'vuelos',
    nombre: tx('Vuelos'),
    icono: 'vuelos',
    campos: [
      { tipo: 'fecha', nombre: tx('Día') },
      { tipo: 'hora', nombre: tx('Salida') },
      { tipo: 'hora', nombre: tx('Llegada') },
      { tipo: 'texto', nombre: tx('Nº de vuelo') },
      { tipo: 'texto', nombre: tx('Aerolínea') },
      { tipo: 'texto', nombre: tx('Terminal') },
      { tipo: 'texto', nombre: tx('Localizador') },
      { tipo: 'archivo', nombre: tx('Tarjeta de embarque') },
    ],
    conHecho: false,
    orden: 'fecha',
  },
  {
    id: 'restaurantes',
    nombre: tx('Restaurantes'),
    icono: 'comida',
    campos: [
      { tipo: 'fecha', nombre: tx('Día') },
      { tipo: 'hora', nombre: tx('Hora') },
      { tipo: 'texto', nombre: tx('Dirección') },
      { tipo: 'enlace', nombre: tx('Enlace') },
      { tipo: 'precio', nombre: tx('Precio') },
    ],
    conHecho: true,
    orden: 'fecha',
  },
  { id: 'blanco', nombre: tx('En blanco'), icono: 'lista', campos: [], conHecho: true, orden: 'manual' },
];

/** Un apartado nuevo a partir de una base (con los textos ya en el idioma de ahora). */
export function listaDesdeBase(base: BaseLista, color: string): Lista {
  // La tienda de «Compras» va en su columna de siempre.
  const campos = base.campos.map((c) => (base.id === 'compras' && c.tipo === 'texto' ? { id: CAMPO_TIENDA, nombre: t(c.nombre), tipo: c.tipo } : nuevoCampo(c.tipo, t(c.nombre))));
  return { id: nuevaListaId(), nombre: base.id === 'blanco' ? t('Nuevo apartado') : t(base.nombre), icono: base.icono, color, campos, conHecho: base.conHecho, orden: base.orden };
}

/** Los campos de los apartados de antes (sin `campos` guardados): los de «Compras». */
export const camposDeSiempre = (): CampoLista[] => [
  { id: CAMPO_PRECIO, nombre: t('Precio orientativo'), tipo: 'rango' },
  { id: CAMPO_TIENDA, nombre: t('Dónde (tienda o sitio)'), tipo: 'texto' },
  { id: CAMPO_CIUDAD, nombre: t('Ciudad'), tipo: 'ciudad' },
];

// ───── Leer sin fiarse ─────

const COLOR = /^#[0-9a-f]{6}$/i;
const ID_CAMPO = /^(_precio|_tienda|_ciudad|c-[a-z0-9]{1,12})$/;

function leerCampos(v: unknown): CampoLista[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const vistos = new Set<string>();
  return (v as Record<string, unknown>[]).flatMap((c): CampoLista[] => {
    if (!c || typeof c.id !== 'string' || !ID_CAMPO.test(c.id) || vistos.has(c.id)) return [];
    if (typeof c.nombre !== 'string' || !TIPOS_CAMPO.includes(c.tipo as TipoCampo)) return [];
    const tipo = c.tipo as TipoCampo;
    if (ID_FIJO[tipo] && ID_FIJO[tipo] !== c.id) return [];
    vistos.add(c.id);
    const campo: CampoLista = { id: c.id, nombre: c.nombre.trim().slice(0, 60), tipo };
    if (tipo === 'opciones') campo.opciones = Array.isArray(c.opciones) ? c.opciones.filter((o): o is string => typeof o === 'string' && !!o.trim()).map((o) => o.trim().slice(0, 60)).slice(0, 30) : [];
    if (tipo === 'fecha') campo.avisar = c.avisar === true;
    return [campo];
  });
}

/** Lee las listas guardadas en los ajustes sin fiarse de ellas. Las de antes (sin campos) salen como «Compras». */
export function leerListas(v: unknown): Lista[] {
  if (!Array.isArray(v)) return [];
  const vistas = new Set<string>();
  return (v as Record<string, unknown>[]).flatMap((l): Lista[] => {
    if (!l || typeof l.id !== 'string' || !l.id || vistas.has(l.id) || typeof l.nombre !== 'string' || !l.nombre.trim()) return [];
    vistas.add(l.id);
    return [
      {
        id: l.id,
        nombre: l.nombre.trim(),
        icono: ICONOS_LISTA.includes(l.icono as IconoLista) ? (l.icono as IconoLista) : 'lista',
        color: typeof l.color === 'string' && COLOR.test(l.color) ? l.color : '#2d4b73',
        campos: leerCampos(l.campos) ?? camposDeSiempre(),
        conHecho: l.conHecho !== false,
        orden: l.orden === 'fecha' ? 'fecha' : 'manual',
      },
    ];
  });
}

const esImporte = (v: unknown): v is Importe =>
  !!v && typeof v === 'object' && typeof (v as Importe).importe === 'number' && Number.isFinite((v as Importe).importe) && typeof (v as Importe).moneda === 'string';

/** Los valores guardados (JSON) sin fiarse: solo textos, números, sí/no e importes. */
export function leerValores(json: unknown): Record<string, ValorCampo> {
  let v: unknown = json;
  if (typeof json === 'string') {
    try {
      v = JSON.parse(json);
    } catch {
      return {};
    }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const res: Record<string, ValorCampo> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (!/^c-[a-z0-9]{1,12}$/.test(k)) continue;
    if (typeof x === 'string' || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x))) res[k] = x;
    else if (esImporte(x)) res[k] = { importe: x.importe, moneda: x.moneda };
  }
  return res;
}

// ───── Leer un campo de un elemento ─────

/** ¿Tiene algo ese campo? */
export function tieneValor(e: Elemento, c: CampoLista): boolean {
  if (c.id === CAMPO_PRECIO) return e.precioMin !== undefined || e.precioMax !== undefined;
  if (c.id === CAMPO_TIENDA) return !!e.tienda;
  if (c.id === CAMPO_CIUDAD) return !!e.ciudad;
  const v = e.valores[c.id];
  return v !== undefined && v !== '' && !(c.tipo === 'siNo' && v === false);
}

/** "¥3.900 – ¥9.500" o "¥7.980". */
export function rangoPrecio(min: number | undefined, max: number | undefined, moneda: string): string | undefined {
  if (min === undefined && max === undefined) return undefined;
  if (min === undefined || max === undefined || min === max) return enMoneda((min ?? max)!, moneda);
  return `${enMoneda(min, moneda)} – ${enMoneda(max, moneda)}`;
}

/** Lo que se enseña de un campo (undefined si está vacío). Los archivos no tienen texto. */
export function textoCampo(e: Elemento, c: CampoLista, monedaPorDefecto: string): string | undefined {
  if (!tieneValor(e, c)) return undefined;
  if (c.id === CAMPO_PRECIO) return rangoPrecio(e.precioMin, e.precioMax, e.moneda ?? monedaPorDefecto);
  if (c.id === CAMPO_TIENDA) return e.tienda;
  if (c.id === CAMPO_CIUDAD) return e.ciudad;
  const v = e.valores[c.id];
  switch (c.tipo) {
    case 'precio':
      return esImporte(v) ? enMoneda(v.importe, v.moneda) : undefined;
    case 'fecha':
      return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? fechaCorta(v) : undefined;
    case 'siNo':
      return v === true ? c.nombre : undefined;
    case 'numero':
      return typeof v === 'number' ? new Intl.NumberFormat(locale()).format(v) : undefined;
    case 'enlace':
      return typeof v === 'string' ? v.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] : undefined;
    case 'archivo':
      return undefined;
    default:
      return typeof v === 'string' ? v : undefined;
  }
}

/** Lo que sale debajo del nombre en la lista: los 3 primeros campos con algo (sin textos largos ni archivos). */
export function resumenElemento(e: Elemento, l: Lista, monedaPorDefecto: string, sin: string[] = []): string {
  return l.campos
    .filter((c) => c.tipo !== 'textoLargo' && c.tipo !== 'archivo' && !sin.includes(c.id))
    .map((c) => textoCampo(e, c, monedaPorDefecto))
    .filter((x): x is string => !!x)
    .slice(0, 3)
    .join(' · ');
}

/** Los archivos (nombres en la tabla de fotos) de un elemento. */
export function archivosDe(e: Elemento, l: Lista): string[] {
  return l.campos.filter((c) => c.tipo === 'archivo').flatMap((c) => (typeof e.valores[c.id] === 'string' && e.valores[c.id] ? [e.valores[c.id] as string] : []));
}

/** Día (y hora) de un elemento: el primer campo de fecha y el primer campo de hora. */
export function fechaDe(e: Elemento, l: Lista): { fecha: string; hora?: string } | undefined {
  const cf = l.campos.find((c) => c.tipo === 'fecha');
  const f = cf && e.valores[cf.id];
  if (typeof f !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(f)) return undefined;
  const ch = l.campos.find((c) => c.tipo === 'hora');
  const h = ch && e.valores[ch.id];
  return { fecha: f, hora: typeof h === 'string' && /^\d{2}:\d{2}$/.test(h) ? h : undefined };
}

/**
 * Para los avisos del móvil (columnas `aviso` y `aviso_diario`): el día del primer campo de fecha con «avisar», como instante
 * ISO si hay hora (en la zona del viaje) o como 'AAAA-MM-DD' si no. Sin aviso: null. Lo hecho no avisa.
 */
export function avisoDe(e: Elemento, l: Lista, zona: string): { aviso: string | null; avisoDiario: 0 | 1 } {
  const cf = l.campos.find((c) => c.tipo === 'fecha' && c.avisar);
  const f = cf && e.valores[cf.id];
  if (!cf || typeof f !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(f) || (l.conHecho && e.hecho)) return { aviso: null, avisoDiario: 0 };
  const ch = l.campos.find((c) => c.tipo === 'hora');
  const h = ch && e.valores[ch.id];
  const aviso = typeof h === 'string' && /^\d{2}:\d{2}$/.test(h) ? instanteEnZona(f, h, zona).toISOString() : f;
  return { aviso, avisoDiario: l.conHecho ? 1 : 0 };
}

/** Pendientes primero; dentro, por fecha (si la lista va por fecha) o por el orden de siempre. */
export function ordenarElementos(elementos: Elemento[], l?: Lista): Elemento[] {
  const clave = (e: Elemento) => {
    const f = l && l.orden === 'fecha' ? fechaDe(e, l) : undefined;
    return f ? `${f.fecha} ${f.hora ?? '99:99'}` : '9999';
  };
  return [...elementos].sort(
    (a, b) =>
      (l?.conHecho === false ? 0 : Number(a.hecho) - Number(b.hecho)) ||
      clave(a).localeCompare(clave(b)) ||
      a.orden - b.orden ||
      a.nombre.localeCompare(b.nombre, locale()),
  );
}

// ───── Precio (para «Lo pendiente costaría» y apuntar el gasto) ─────

/** El precio de un elemento: el orientativo de siempre o, si la lista no lo tiene, el primer campo de precio. */
export function precioDe(e: Elemento, l: Lista | undefined, monedaPorDefecto: string): { min: number; max: number; moneda: string } | undefined {
  if (!l || l.campos.some((c) => c.id === CAMPO_PRECIO)) {
    if (e.precioMin === undefined && e.precioMax === undefined) return undefined;
    return { min: e.precioMin ?? e.precioMax!, max: e.precioMax ?? e.precioMin!, moneda: e.moneda ?? monedaPorDefecto };
  }
  const c = l.campos.find((x) => x.tipo === 'precio');
  const v = c && e.valores[c.id];
  return esImporte(v) ? { min: v.importe, max: v.importe, moneda: v.moneda } : undefined;
}

/** ¿La lista tiene algún precio? */
export const tienePrecio = (l: Lista) => l.campos.some((c) => c.tipo === 'rango' || c.tipo === 'precio');

export interface ResumenLista {
  total: number;
  hechos: number;
  /** Lo que costaría lo pendiente, por moneda: [mínimo, máximo]. Sin máximo, cuenta el mínimo (y al revés). */
  pendientePorMoneda: Record<string, [number, number]>;
}

export function resumirLista(elementos: Elemento[], monedaPorDefecto: string, l?: Lista): ResumenLista {
  const pendientePorMoneda: Record<string, [number, number]> = {};
  for (const e of elementos) {
    if (e.hecho && l?.conHecho !== false) continue;
    const p = precioDe(e, l, monedaPorDefecto);
    if (!p) continue;
    const [a, b] = pendientePorMoneda[p.moneda] ?? [0, 0];
    pendientePorMoneda[p.moneda] = [a + p.min, b + p.max];
  }
  return { total: elementos.length, hechos: elementos.filter((e) => e.hecho).length, pendientePorMoneda };
}

/** El importe y la moneda con los que se propone apuntar el gasto al comprarlo (el mínimo, que suele ser lo buscado). */
export function precioPropuesto(e: Elemento, l: Lista | undefined, monedaPorDefecto: string): { importe: number; moneda: string } | undefined {
  const p = precioDe(e, l, monedaPorDefecto);
  return p && { importe: p.min, moneda: p.moneda };
}
