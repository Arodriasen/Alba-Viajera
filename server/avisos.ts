/**
 * Qué avisos tocan para un móvil (TypeScript puro). Una reserva pendiente con fecha de venta avisa:
 * 3 días antes y 1 día antes a la hora de avisos del móvil, el mismo día a esa hora (si la venta es más tarde),
 * 15 minutos antes de la venta y, después del día de la venta, cada día a esa hora hasta que se compre o se
 * descarte (salvo que la reserva o el móvil tengan apagados los recordatorios diarios).
 * Cada aviso tiene una clave: se manda una sola vez. La clave lleva la fecha de venta: si se cambia, se empieza de nuevo.
 */

export type Idioma = 'es' | 'en';

export interface Suscripcion {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  zona: string;
  /** "HH:MM" en `zona`. */
  hora: string;
  idioma: Idioma;
  diarios: boolean;
}

export interface ReservaAviso {
  /** Id completo (con el viaje delante salvo en Japón). */
  id: string;
  titulo: string;
  venta: Date;
  /** Recordar cada día después de la venta. */
  recordar: boolean;
  /** Día en que se usa ('AAAA-MM-DD'): pasado ese día ya no se recuerda. */
  fechaUso?: string;
}

export type TipoAviso = 'v3' | 'v1' | 'v0' | 'v15' | 'diario';

export interface Aviso {
  clave: string;
  tipo: TipoAviso;
  titulo: string;
  cuerpo: string;
  url: string;
}

export const HORA_POR_DEFECTO = '10:00';
export const MINUTOS_ANTES = 15;

/** Fecha ('AAAA-MM-DD') y hora ('HH:MM') de reloj de un instante en una zona. */
export function enZona(instante: Date, zona: string): { fecha: string; hora: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: zona, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(instante)
      .map((x) => [x.type, x.value]),
  );
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

/** Días de `desde` a `hasta` (fechas de calendario). */
export function diasHasta(desde: string, hasta: string): number {
  const ms = (f: string) => Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
  return Math.round((ms(hasta) - ms(desde)) / 86_400_000);
}

/** Dónde se abre la reserva al tocar el aviso: `/reserva/<id sin viaje>?viaje=<viaje>`. */
export function urlDeReserva(id: string): string {
  const i = id.indexOf(':');
  return i < 0 ? `/reserva/${encodeURIComponent(id)}?viaje=japon` : `/reserva/${encodeURIComponent(id.slice(i + 1))}?viaje=${encodeURIComponent(id.slice(0, i))}`;
}

const TEXTOS: Record<Idioma, Record<TipoAviso | 'prueba' | 'pruebaTitulo', string>> = {
  es: {
    v3: 'Sale a la venta en 3 días: {cuando}.',
    v1: 'Sale a la venta mañana a las {hora}.',
    v0: 'Sale hoy a la venta a las {hora}.',
    v15: 'Sale a la venta en 15 minutos ({hora}).',
    diario: 'Sigue sin comprar (salió a la venta el {fecha}). Márcala como hecha o descártala y dejará de avisar.',
    pruebaTitulo: 'Alba Viajera',
    prueba: 'Así te llegarán los avisos de las reservas.',
  },
  en: {
    v3: 'Goes on sale in 3 days: {cuando}.',
    v1: 'Goes on sale tomorrow at {hora}.',
    v0: 'Goes on sale today at {hora}.',
    v15: 'Goes on sale in 15 minutes ({hora}).',
    diario: 'Still not bought (it went on sale on {fecha}). Mark it as done or discard it to stop this reminder.',
    pruebaTitulo: 'Alba Viajera',
    prueba: 'This is how booking reminders will look.',
  },
};

const rellenar = (texto: string, valores: Record<string, string>) => texto.replace(/\{(\w+)\}/g, (_, k: string) => valores[k] ?? '');

function cuerpo(tipo: TipoAviso, venta: Date, s: Suscripcion): string {
  const locale = s.idioma === 'en' ? 'en-GB' : 'es-ES';
  const hora = new Intl.DateTimeFormat(locale, { timeZone: s.zona, hour: '2-digit', minute: '2-digit' }).format(venta);
  const fecha = new Intl.DateTimeFormat(locale, { timeZone: s.zona, day: 'numeric', month: 'short' }).format(venta);
  const cuando = new Intl.DateTimeFormat(locale, { timeZone: s.zona, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(venta);
  return rellenar(TEXTOS[s.idioma][tipo], { hora, fecha, cuando });
}

export function avisoDePrueba(s: Pick<Suscripcion, 'idioma'>): { titulo: string; cuerpo: string; url: string } {
  return { titulo: TEXTOS[s.idioma].pruebaTitulo, cuerpo: TEXTOS[s.idioma].prueba, url: '/hoy' };
}

/** Los avisos que tocan ahora para este móvil y aún no se han mandado. */
export function avisosQueTocan(s: Suscripcion, reservas: ReservaAviso[], ahora: Date, enviados: ReadonlySet<string>): Aviso[] {
  const hoy = enZona(ahora, s.zona);
  const yaEsLaHora = hoy.hora >= s.hora;
  const avisos: Aviso[] = [];

  for (const r of reservas) {
    const venta = enZona(r.venta, s.zona);
    const faltan = diasHasta(hoy.fecha, venta.fecha);
    const base = `${s.id}|${r.id}|${r.venta.toISOString()}`;
    const tipos: { tipo: TipoAviso; clave: string }[] = [];

    if (yaEsLaHora && faltan === 3) tipos.push({ tipo: 'v3', clave: `${base}|v3` });
    if (yaEsLaHora && faltan === 1) tipos.push({ tipo: 'v1', clave: `${base}|v1` });
    const quedanMs = r.venta.getTime() - ahora.getTime();
    // El del mismo día solo si aún falta más que para el de 15 minutos (para no mandar los dos a la vez).
    if (yaEsLaHora && faltan === 0 && venta.hora > s.hora && quedanMs > MINUTOS_ANTES * 60_000) tipos.push({ tipo: 'v0', clave: `${base}|v0` });
    if (quedanMs > 0 && quedanMs <= MINUTOS_ANTES * 60_000) tipos.push({ tipo: 'v15', clave: `${base}|v15` });
    const usada = r.fechaUso !== undefined && r.fechaUso < hoy.fecha;
    if (yaEsLaHora && faltan < 0 && r.recordar && s.diarios && !usada) tipos.push({ tipo: 'diario', clave: `${base}|d${hoy.fecha}` });

    for (const { tipo, clave } of tipos) {
      if (enviados.has(clave)) continue;
      avisos.push({ clave, tipo, titulo: r.titulo, cuerpo: cuerpo(tipo, r.venta, s), url: urlDeReserva(r.id) });
    }
  }
  return avisos;
}
