/**
 * Alertas de Japón con la app cerrada (TypeScript puro): terremotos y tsunamis (P2PQuake) y alertas serias de la JMA
 * (警報 y 特別警報) donde estéis ese día, SOLO durante el viaje. Lo decide el Worker cada minuto (la JMA, cada 10).
 * Terremoto: intensidad 3 o más de día y 4 o más de noche (de 22:00 a 7:00, hora de Japón) en vuestra prefectura.
 */

import { avisosActivos, lugarLegible, shindo } from '@/domain/clima';
import type { ConfigViaje } from '@/domain/config';
import { lugaresDeAlertas, type LugarAlertas } from '@/domain/alertasLugar';
import { EN } from '@/domain/traducciones/en';
import type { Alojamiento } from '@/domain/viaje';

import { enZona, type Aviso, type Idioma, type Suscripcion } from './avisos';

/** Texto en el idioma del móvil (las claves son el español, como en la app). */
const tr = (texto: string, idioma: Idioma) => (idioma === 'en' ? (EN[texto] ?? texto) : texto);
const rellenar = (texto: string, v: Record<string, string>) => texto.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');

// ───── Dónde estáis hoy ─────

export interface LugarHoy {
  /** Prefecturas en japonés ('東京都'). */
  prefs: string[];
  /** Dónde mirar las alertas de la JMA: su oficina y, si se sabe, la zona exacta. */
  lugares: LugarAlertas[];
}

/**
 * Dónde estáis hoy (ver src/domain/alertasLugar.ts: la ciudad del día o del hotel de esta noche, y la de anoche), con su
 * prefectura y su oficina/zona de la JMA. Fuera de las fechas del viaje, si no es en Japón o sin ninguna prefectura, nada.
 */
export function lugaresDeHoy(config: ConfigViaje, hoy: string, ciudadDia: string | undefined, alojamientos: Alojamiento[]): LugarHoy | undefined {
  const lugares = lugaresDeAlertas(config, hoy, ciudadDia, alojamientos);
  return lugares.length ? { prefs: [...new Set(lugares.map((l) => l.pref))], lugares } : undefined;
}

// ───── Qué ha pasado ─────

export type Evento =
  | { tipo: 'terremoto'; clave: string; hora: Date; escala: number; pref: string }
  | { tipo: 'tsunami'; clave: string; nivel: 'aviso-grave' | 'aviso' | 'vigilancia'; zonas: string[] }
  | { tipo: 'meteo'; clave: string; nombre: string; emergencia: boolean; ciudad: string };

/** "2026/11/16 13:28:00" (hora de Japón) → instante. */
const fechaP2p = (t: string) => new Date(`${t.replace(/\//g, '-').replace(' ', 'T')}+09:00`);

const MAX_ANTIGUEDAD_MS = 30 * 60_000;

/** ¿Es de noche en Japón (de 22:00 a 7:00)? */
export function deNocheEnJapon(instante: Date): boolean {
  const h = Number(enZona(instante, 'Asia/Tokyo').hora.slice(0, 2));
  return h >= 22 || h < 7;
}

interface P2pTerremoto {
  code?: number;
  earthquake?: { time?: string };
  points?: { pref?: string; scale?: number }[];
}

/** Terremotos de la última media hora que se han notado en vuestras prefecturas con la intensidad mínima (3 de día, 4 de noche). */
export function terremotosParaAvisar(json: unknown, prefs: string[], ahora: Date): Evento[] {
  if (!Array.isArray(json) || !prefs.length) return [];
  // Cada terremoto llega varias veces (primer aviso y detalle): se queda la mayor intensidad en vuestras prefecturas.
  const porHora = new Map<string, { hora: Date; escala: number; pref: string }>();
  for (const e of json as P2pTerremoto[]) {
    const t = e?.earthquake?.time;
    if (e?.code !== 551 || !t) continue;
    const hora = fechaP2p(t);
    if (Number.isNaN(hora.getTime()) || ahora.getTime() - hora.getTime() > MAX_ANTIGUEDAD_MS) continue;
    for (const p of e.points ?? []) {
      if (!p?.pref || !prefs.includes(p.pref) || typeof p.scale !== 'number') continue;
      const ya = porHora.get(t);
      if (!ya || p.scale > ya.escala) porHora.set(t, { hora, escala: p.scale, pref: p.pref });
    }
  }
  return [...porHora.entries()]
    .filter(([, x]) => x.escala >= (deNocheEnJapon(x.hora) ? 40 : 30))
    .map(([t, x]) => ({ tipo: 'terremoto' as const, clave: `eq${t}`, ...x }));
}

interface P2pTsunami {
  code?: number;
  cancelled?: boolean;
  issue?: { time?: string };
  areas?: { grade?: string; name?: string }[];
}

/** El último boletín de tsunami (de las últimas 24 h, sin cancelar) si toca la costa de alguna de vuestras prefecturas. */
export function tsunamiParaAvisar(json: unknown, prefs: string[], ahora: Date): Evento[] {
  const ultimo = Array.isArray(json) ? (json[0] as P2pTsunami | undefined) : undefined;
  const t = ultimo?.issue?.time;
  if (!ultimo || ultimo.code !== 552 || ultimo.cancelled || !t || !prefs.length) return [];
  if (ahora.getTime() - fechaP2p(t).getTime() > 86_400_000) return [];
  // Las zonas de tsunami van por costa ("東京湾内湾", "大阪府"…): basta con que lleven el nombre de la prefectura.
  const raices = prefs.map((p) => p.replace(/[都府県]$/, ''));
  const nivel = (g?: string) => (g === 'MajorWarning' ? 'aviso-grave' : g === 'Warning' ? 'aviso' : g === 'Watch' ? 'vigilancia' : undefined);
  const nuestras = (ultimo.areas ?? []).filter((a) => a?.name && nivel(a.grade) && raices.some((r) => a.name!.includes(r)));
  if (!nuestras.length) return [];
  const orden = ['aviso-grave', 'aviso', 'vigilancia'] as const;
  const peor = orden.find((n) => nuestras.some((a) => nivel(a.grade) === n))!;
  return [{ tipo: 'tsunami', clave: `ts${t}|${peor}`, nivel: peor, zonas: nuestras.map((a) => a.name!) }];
}

/**
 * Alertas serias (警報, 特別警報) en vigor donde estéis: en la zona exacta si se sabe; si no, en toda la prefectura (mejor
 * avisar de más que callar). Una vez al día por tipo de alerta y zona (o prefectura).
 */
export function meteoParaAvisar(json: unknown, lugar: Pick<LugarAlertas, 'zona' | 'oficina' | 'ciudad'>, hoy: string): Evento[] {
  const areas = (json as { areaTypes?: { areas?: { code: string; warnings?: { code: string; status: string }[] }[] }[] })?.areaTypes?.[0]?.areas;
  if (!Array.isArray(areas) || !areas.length) return [];
  const zona = lugar.zona && areas.some((a) => a.code === lugar.zona) ? lugar.zona : undefined;
  // Con la zona exacta, solo esa; sin ella, toda la prefectura.
  return avisosActivos(areas, zona)
    .filter((a) => a.nivel !== 'precaucion')
    .map((a) => ({ tipo: 'meteo' as const, clave: `m${zona ?? lugar.oficina}|${a.codigo}|${hoy}`, nombre: a.nombre, emergencia: a.nivel === 'emergencia', ciudad: lugar.ciudad }));
}

// ───── Los avisos ─────

const TEXTOS = {
  es: {
    terremoto: 'Terremoto: intensidad {i} en {donde}',
    terremotoCuerpo: 'A las {hora}. Agachaos, cubríos y agarraos; proteged la cabeza. Toca para ver qué hacer.',
    'aviso-grave': 'AVISO GRAVE DE TSUNAMI',
    aviso: 'Aviso de tsunami',
    vigilancia: 'Vigilancia de tsunami',
    tsunamiCuerpo: 'En {zonas}. Alejaos de la costa y subid a un sitio alto. Toca para ver qué hacer.',
    meteo: '{nombre} en {ciudad}',
    meteoCuerpo: 'Alerta de la JMA (警報). Toca para ver los avisos y qué hacer.',
    emergenciaCuerpo: 'EMERGENCIA de la JMA (特別警報): seguid las instrucciones oficiales. Toca para ver qué hacer.',
  },
  en: {
    terremoto: 'Earthquake: intensity {i} in {donde}',
    terremotoCuerpo: 'At {hora}. Drop, cover and hold on; protect your heads. Tap for what to do.',
    'aviso-grave': 'MAJOR TSUNAMI WARNING',
    aviso: 'Tsunami warning',
    vigilancia: 'Tsunami advisory',
    tsunamiCuerpo: 'In {zonas}. Move away from the coast and get to high ground. Tap for what to do.',
    meteo: '{nombre} in {ciudad}',
    meteoCuerpo: 'JMA warning (警報). Tap to see the warnings and what to do.',
    emergenciaCuerpo: 'JMA EMERGENCY (特別警報): follow official instructions. Tap for what to do.',
  },
} as const;

/** Los avisos de alertas para un móvil (en su idioma y su hora), sin los ya mandados. */
export function avisosDeAlertas(s: Suscripcion, eventos: Evento[], enviados: ReadonlySet<string>): Aviso[] {
  const x = TEXTOS[s.idioma];
  const avisos: Aviso[] = [];
  for (const e of eventos) {
    const clave = `${s.id}|${e.clave}`;
    if (enviados.has(clave)) continue;
    let titulo: string;
    let cuerpo: string;
    if (e.tipo === 'terremoto') {
      const donde = lugarLegible(e.pref).es ?? e.pref;
      const hora = new Intl.DateTimeFormat(s.idioma === 'en' ? 'en-GB' : 'es-ES', { timeZone: s.zona, hour: '2-digit', minute: '2-digit' }).format(e.hora);
      titulo = rellenar(x.terremoto, { i: tr(shindo(e.escala), s.idioma), donde: tr(donde, s.idioma) });
      cuerpo = rellenar(x.terremotoCuerpo, { hora });
    } else if (e.tipo === 'tsunami') {
      titulo = x[e.nivel];
      cuerpo = rellenar(x.tsunamiCuerpo, { zonas: e.zonas.slice(0, 3).join(', ') + (e.zonas.length > 3 ? '…' : '') });
    } else {
      titulo = rellenar(x.meteo, { nombre: tr(e.nombre, s.idioma), ciudad: tr(e.ciudad, s.idioma) });
      cuerpo = e.emergencia ? x.emergenciaCuerpo : x.meteoCuerpo;
    }
    avisos.push({ clave, tipo: 'v0', titulo, cuerpo, url: '/avisos' });
  }
  return avisos;
}
