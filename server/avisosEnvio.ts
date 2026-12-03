import { z } from 'zod';

import { avisosQueTocan, HORA_POR_DEFECTO, type Idioma, type ReservaAviso, type Suscripcion } from './avisos';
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
  };
  await db.batch([
    db
      .prepare(
        `INSERT INTO suscripciones (id, endpoint, p256dh, auth, zona, hora, idioma, diarios, creada, actualizada)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, zona = excluded.zona,
           hora = excluded.hora, idioma = excluded.idioma, diarios = excluded.diarios, actualizada = excluded.actualizada`,
      )
      .bind(s.id, s.endpoint, s.p256dh, s.auth, s.zona, s.hora, s.idioma, s.diarios ? 1 : 0, ahora, ahora),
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
}
interface FilaReservaAviso {
  id: string;
  titulo: string;
  venta: string;
  recordar: number | null;
  fecha_uso: string | null;
}

const aSuscripcion = (f: FilaSuscripcion): Suscripcion => ({ ...f, idioma: (f.idioma === 'en' ? 'en' : 'es') as Idioma, diarios: f.diarios !== 0 });

export async function suscripcionPorEndpoint(db: BaseDatos, endpoint: string): Promise<Suscripcion | undefined> {
  const [r] = await db.batch<FilaSuscripcion>([db.prepare('SELECT * FROM suscripciones WHERE id = ?').bind(await idDeEndpoint(endpoint))]);
  return r.results[0] && aSuscripcion(r.results[0]);
}

/** Lo que hace el Worker cada pocos minutos: manda lo que toque a cada móvil y apunta lo mandado. */
export async function mandarAvisos(db: BaseDatos, enviar: Enviar, ahora = new Date()): Promise<{ enviados: number; caducadas: number; errores: number }> {
  const limite = ahora.getTime() - DIAS_GUARDADOS * 86_400_000;
  const [subs, reservas, enviados] = await db.batch([
    db.prepare('SELECT * FROM suscripciones'),
    db.prepare("SELECT id, titulo, venta, recordar, fecha_uso FROM reservas WHERE borrado = 0 AND estado = 'pendiente' AND venta IS NOT NULL"),
    db.prepare('SELECT clave FROM avisos_enviados WHERE enviado >= ?').bind(limite),
  ]);
  const yaEnviados = new Set((enviados.results as { clave: string }[]).map((f) => f.clave));
  const lista: ReservaAviso[] = (reservas.results as FilaReservaAviso[])
    .map((f) => ({ id: f.id, titulo: f.titulo, venta: new Date(f.venta), recordar: f.recordar !== 0, fechaUso: f.fecha_uso ?? undefined }))
    .filter((r) => !Number.isNaN(r.venta.getTime()));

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
