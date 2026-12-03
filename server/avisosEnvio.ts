import { z } from 'zod';

import { leerConfig } from '@/domain/config';
import type { Alojamiento, EstadoAlojamiento } from '@/domain/viaje';

import type { LugarAlertas } from '@/domain/alertasLugar';

import { avisosDeAlertas, lugaresDeHoy, meteoParaAvisar, terremotosParaAvisar, tsunamiParaAvisar, type Evento, type LugarHoy } from './alertas';
import { avisosQueTocan, enZona, HORA_POR_DEFECTO, type Aviso, type Idioma, type ObjetivoAviso, type Suscripcion } from './avisos';
import type { BaseDatos } from './sincronizacion';
import type { DestinoPush, ResultadoPush } from './webPush';

/** Lo que llega en el aviso al móvil (lo pinta public/sw-avisos.js). */
export interface ContenidoAviso {
  titulo: string;
  cuerpo: string;
  url: string;
  /** Avisos con la misma etiqueta se sustituyen en el móvil en vez de acumularse. */
  etiqueta?: string;
}

export type Enviar = (destino: DestinoPush, contenido: ContenidoAviso) => Promise<ResultadoPush>;

const DIAS_GUARDADOS = 60;

/** Lo que manda el móvil a /api/avisos al activar o cambiar sus avisos. */
export const PeticionSuscripcion = z.object({
  suscripcion: z.object({
    endpoint: z.string().url().max(1000).startsWith('https://'),
    keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
  }),
  zona: z.string().min(1).max(60).refine((zona) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: zona });
      return true;
    } catch {
      return false;
    }
  }),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default(HORA_POR_DEFECTO),
  idioma: z.enum(['es', 'en']).default('es'),
  diarios: z.boolean().default(true),
  alertas: z.boolean().default(true),
});
export type PeticionSuscripcion = z.infer<typeof PeticionSuscripcion>;

/** Id corto de una suscripción (para las claves de lo enviado). */
export async function idDeEndpoint(endpoint: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)));
  return Array.from(h.slice(0, 8)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function guardarSuscripcion(db: BaseDatos, p: PeticionSuscripcion, ahora = Date.now()): Promise<Suscripcion> {
  const s: Suscripcion = {
    id: await idDeEndpoint(p.suscripcion.endpoint),
    endpoint: p.suscripcion.endpoint,
    p256dh: p.suscripcion.keys.p256dh,
    auth: p.suscripcion.keys.auth,
    zona: p.zona,
    hora: p.hora,
    idioma: p.idioma,
    diarios: p.diarios,
    alertas: p.alertas,
  };
  await db.batch([
    db
      .prepare(
        `INSERT INTO suscripciones (id, endpoint, p256dh, auth, zona, hora, idioma, diarios, alertas, creada, actualizada)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, zona = excluded.zona,
           hora = excluded.hora, idioma = excluded.idioma, diarios = excluded.diarios, alertas = excluded.alertas,
           actualizada = excluded.actualizada`,
      )
      .bind(s.id, s.endpoint, s.p256dh, s.auth, s.zona, s.hora, s.idioma, s.diarios ? 1 : 0, s.alertas === false ? 0 : 1, ahora, ahora),
  ]);
  return s;
}

export async function borrarSuscripcion(db: BaseDatos, endpoint: string): Promise<void> {
  await db.batch([db.prepare('DELETE FROM suscripciones WHERE id = ?').bind(await idDeEndpoint(endpoint))]);
}

interface FilaSuscripcion {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  zona: string;
  hora: string;
  idioma: string;
  diarios: number;
  alertas?: number | null;
}
interface FilaReservaAviso {
  id: string;
  titulo: string;
  venta: string;
  recordar: number | null;
  fecha_uso: string | null;
}
interface FilaElementoAviso {
  id: string;
  nombre: string;
  aviso: string;
  aviso_diario: number | null;
}

const aSuscripcion = (f: FilaSuscripcion): Suscripcion => ({
  ...f,
  idioma: (f.idioma === 'en' ? 'en' : 'es') as Idioma,
  diarios: f.diarios !== 0,
  alertas: f.alertas !== 0,
});

export async function suscripcionPorEndpoint(db: BaseDatos, endpoint: string): Promise<Suscripcion | undefined> {
  const [r] = await db.batch<FilaSuscripcion>([db.prepare('SELECT * FROM suscripciones WHERE id = ?').bind(await idDeEndpoint(endpoint))]);
  return r.results[0] && aSuscripcion(r.results[0]);
}

/** Lo que hace el Worker cada pocos minutos: manda lo que toque a cada móvil y apunta lo mandado. */
export async function mandarAvisos(db: BaseDatos, enviar: Enviar, ahora = new Date()): Promise<{ enviados: number; caducadas: number; errores: number }> {
  const limite = ahora.getTime() - DIAS_GUARDADOS * 86_400_000;
  const [subs, reservas, elementos, enviados] = await db.batch([
    db.prepare('SELECT * FROM suscripciones'),
    db.prepare("SELECT id, titulo, venta, recordar, fecha_uso FROM reservas WHERE borrado = 0 AND estado = 'pendiente' AND venta IS NOT NULL"),
    db.prepare('SELECT id, nombre, aviso, aviso_diario FROM elementos WHERE borrado = 0 AND hecho = 0 AND aviso IS NOT NULL'),
    db.prepare('SELECT clave FROM avisos_enviados WHERE enviado >= ?').bind(limite),
  ]);
  const yaEnviados = new Set((enviados.results as { clave: string }[]).map((f) => f.clave));
  const lista: ObjetivoAviso[] = [
    ...(reservas.results as FilaReservaAviso[])
      .map((f): ObjetivoAviso => ({ id: f.id, clase: 'reserva', titulo: f.titulo, instante: new Date(f.venta), recordar: f.recordar !== 0, hasta: f.fecha_uso ?? undefined }))
      .filter((o) => !Number.isNaN(o.instante!.getTime())),
    // Elementos: 'AAAA-MM-DD' = día sin hora; si no, instante.
    ...(elementos.results as FilaElementoAviso[]).flatMap((f): ObjetivoAviso[] => {
      const base = { id: f.id, clase: 'elemento' as const, titulo: f.nombre, recordar: f.aviso_diario === 1 };
      if (/^\d{4}-\d{2}-\d{2}$/.test(f.aviso)) return [{ ...base, dia: f.aviso }];
      const instante = new Date(f.aviso);
      return Number.isNaN(instante.getTime()) ? [] : [{ ...base, instante }];
    }),
  ];

  const nuevos: string[] = [];
  const caducadas: string[] = [];
  let errores = 0;
  for (const s of (subs.results as FilaSuscripcion[]).map(aSuscripcion)) {
    for (const a of avisosQueTocan(s, lista, ahora, yaEnviados)) {
      const r = await enviar(s, { titulo: a.titulo, cuerpo: a.cuerpo, url: a.url, etiqueta: a.clave.split('|').slice(1, 2).join('') });
      if (r === 'caducada') {
        caducadas.push(s.id);
        break;
      }
      if (r === 'enviado') nuevos.push(a.clave);
      else errores++;
    }
  }

  const sentencias = [
    ...nuevos.map((c) => db.prepare('INSERT OR IGNORE INTO avisos_enviados (clave, enviado) VALUES (?, ?)').bind(c, ahora.getTime())),
    ...caducadas.map((id) => db.prepare('DELETE FROM suscripciones WHERE id = ?').bind(id)),
    db.prepare('DELETE FROM avisos_enviados WHERE enviado < ?').bind(limite),
  ];
  // D1 gratis admite 50 consultas por petición.
  for (let i = 0; i < sentencias.length; i += 40) await db.batch(sentencias.slice(i, i + 40));
  return { enviados: nuevos.length, caducadas: caducadas.length, errores };
}

// ───── Alertas de Japón (terremotos, tsunamis, JMA) ─────

/** Descarga un JSON de fuera (P2PQuake, JMA). En los tests, uno de mentira. */
export type Pedir = (url: string) => Promise<unknown>;

/** Dónde estáis hoy en cada viaje a Japón en curso (normalmente uno). */
async function lugaresEnCurso(db: BaseDatos, hoy: string): Promise<LugarHoy> {
  const [viajes] = await db.batch<{ id: string; valor: string; borrado: number }>([
    db.prepare("SELECT id, valor, borrado FROM ajustes WHERE id = 'viaje' OR id LIKE '%:viaje'"),
  ]);
  const filas = viajes.results;
  // El viaje de Japón de siempre existe aunque no tenga su fila guardada (sale la plantilla), salvo que se haya borrado.
  if (!filas.some((f) => f.id === 'viaje')) filas.push({ id: 'viaje', valor: '', borrado: 0 });
  const prefs = new Set<string>();
  const lugares = new Map<string, LugarAlertas>();
  for (const f of filas) {
    if (f.borrado) continue;
    const config = leerConfig(f.valor || undefined);
    if (config.pais !== 'JP' || hoy < config.inicio || hoy > config.fin) continue;
    const prefijo = f.id === 'viaje' ? '' : f.id.slice(0, f.id.indexOf(':') + 1);
    const [dia, alojs] = await db.batch<Record<string, string | null>>([
      db.prepare('SELECT ciudad FROM dias WHERE id = ? AND borrado = 0').bind(`${prefijo}${hoy}`),
      prefijo
        ? db.prepare('SELECT id, nombre, ciudad, entrada, salida, estado FROM alojamientos WHERE borrado = 0 AND id LIKE ?').bind(`${prefijo}%`)
        : db.prepare("SELECT id, nombre, ciudad, entrada, salida, estado FROM alojamientos WHERE borrado = 0 AND instr(id, ':') = 0"),
    ]);
    const alojamientos = alojs.results.map(
      (a): Alojamiento => ({
        id: String(a.id),
        nombre: String(a.nombre ?? ''),
        ciudad: a.ciudad ?? undefined,
        entrada: a.entrada ?? undefined,
        salida: a.salida ?? undefined,
        estado: (a.estado ?? 'reservado') as EstadoAlojamiento,
      }),
    );
    const l = lugaresDeHoy(config, hoy, dia.results[0]?.ciudad ?? undefined, alojamientos);
    for (const p of l?.prefs ?? []) prefs.add(p);
    for (const x of l?.lugares ?? []) lugares.set(x.zona ?? x.oficina, x);
  }
  return { prefs: [...prefs], lugares: [...lugares.values()] };
}

/** Manda a cada móvil lo que le toque y apunta lo mandado (y olvida los móviles que ya no quieren avisos). */
async function enviarYApuntar(db: BaseDatos, porMovil: [Suscripcion, Aviso[]][], enviar: Enviar, ahora: Date) {
  const nuevos: string[] = [];
  const caducadas: string[] = [];
  let errores = 0;
  for (const [s, avisos] of porMovil) {
    for (const a of avisos) {
      const r = await enviar(s, { titulo: a.titulo, cuerpo: a.cuerpo, url: a.url, etiqueta: a.clave });
      if (r === 'caducada') {
        caducadas.push(s.id);
        break;
      }
      if (r === 'enviado') nuevos.push(a.clave);
      else errores++;
    }
  }
  const sentencias = [
    ...nuevos.map((c) => db.prepare('INSERT OR IGNORE INTO avisos_enviados (clave, enviado) VALUES (?, ?)').bind(c, ahora.getTime())),
    ...caducadas.map((id) => db.prepare('DELETE FROM suscripciones WHERE id = ?').bind(id)),
  ];
  for (let i = 0; i < sentencias.length; i += 40) await db.batch(sentencias.slice(i, i + 40));
  return { enviados: nuevos.length, caducadas: caducadas.length, errores };
}

/**
 * Lo que hace el Worker cada minuto: si hay un viaje a Japón en curso, mira terremotos y tsunamis (P2PQuake) y, con
 * `conMeteo` (cada 10 minutos), las alertas serias de la JMA de las zonas donde estáis hoy, y avisa a los móviles que las quieren.
 */
export async function mandarAlertas(db: BaseDatos, enviar: Enviar, pedir: Pedir, ahora = new Date(), conMeteo = true) {
  const nada = { enviados: 0, caducadas: 0, errores: 0, eventos: 0 };
  const [subs] = await db.batch<FilaSuscripcion>([db.prepare('SELECT * FROM suscripciones WHERE alertas = 1')]);
  if (!subs.results.length) return nada;
  const hoy = enZona(ahora, 'Asia/Tokyo').fecha;
  const lugar = await lugaresEnCurso(db, hoy);
  if (!lugar.prefs.length) return nada;

  const [terremotos, tsunamis] = await Promise.all([
    pedir('https://api.p2pquake.net/v2/history?codes=551&limit=20').catch(() => []),
    pedir('https://api.p2pquake.net/v2/history?codes=552&limit=1').catch(() => []),
  ]);
  const eventos: Evento[] = [...terremotosParaAvisar(terremotos, lugar.prefs, ahora), ...tsunamiParaAvisar(tsunamis, lugar.prefs, ahora)];
  if (conMeteo) {
    const porOficina = new Map<string, unknown>();
    for (const l of lugar.lugares) {
      if (!porOficina.has(l.oficina)) porOficina.set(l.oficina, await pedir(`https://www.jma.go.jp/bosai/warning/data/warning/${l.oficina}.json`).catch(() => undefined));
      eventos.push(...meteoParaAvisar(porOficina.get(l.oficina), l, hoy));
    }
  }
  if (!eventos.length) return nada;

  const [enviados] = await db.batch<{ clave: string }>([db.prepare('SELECT clave FROM avisos_enviados WHERE enviado >= ?').bind(ahora.getTime() - 2 * 86_400_000)]);
  const ya = new Set(enviados.results.map((f) => f.clave));
  const porMovil = subs.results.map(aSuscripcion).map((s): [Suscripcion, Aviso[]] => [s, avisosDeAlertas(s, eventos, ya)]);
  return { ...(await enviarYApuntar(db, porMovil, enviar, ahora)), eventos: eventos.length };
}
