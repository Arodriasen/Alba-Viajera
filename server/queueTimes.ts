/**
 * Respaldo de esperas: Queue-Times.com (gratis, sin clave; exige poner «Powered by Queue-Times.com» con enlace).
 * No tiene CORS, por eso pasa por /api/esperas/<parque>. Solo da abierta/cerrada y minutos de espera.
 */
export const PARQUES_QUEUE_TIMES: Record<string, number> = { tdl: 274, tds: 275, usj: 284 };

interface Ride {
  name?: unknown;
  is_open?: unknown;
  wait_time?: unknown;
}
interface Respuesta {
  lands?: { rides?: Ride[] }[];
  rides?: Ride[];
}

export interface EsperaQueueTimes {
  nombre: string;
  abierta: boolean;
  espera?: number;
}

/** Junta las atracciones de todas las zonas y las sueltas (USJ las da sueltas). */
export function esperasDeQueueTimes(datos: unknown): EsperaQueueTimes[] {
  const d = (datos ?? {}) as Respuesta;
  const rides = [...(d.lands ?? []).flatMap((l) => l.rides ?? []), ...(d.rides ?? [])];
  const vistas = new Set<string>();
  const res: EsperaQueueTimes[] = [];
  for (const r of rides) {
    if (typeof r.name !== 'string' || !r.name.trim() || vistas.has(r.name)) continue;
    vistas.add(r.name);
    const abierta = r.is_open === true;
    res.push({ nombre: r.name.trim(), abierta, espera: abierta && typeof r.wait_time === 'number' ? r.wait_time : undefined });
  }
  return res;
}
