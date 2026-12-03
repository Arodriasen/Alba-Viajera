/**
 * Qué avisos tocan para un móvil (TypeScript puro). Avisan:
 *  - las reservas pendientes con fecha de venta (`clase: 'reserva'`),
 *  - los elementos de los apartados con un campo de fecha marcado «avisar» y sin hacer (`clase: 'elemento'`).
 * 3 días antes y 1 día antes a la hora de avisos del móvil; el mismo día a esa hora (con hora: si es más tarde y falta
 * más de 15 min); 15 minutos antes (solo con hora) y, después de ese día, cada día a esa hora hasta que se haga (salvo
 * que esté apagado en la reserva/apartado o en el móvil).
 * Cada aviso tiene una clave: se manda una sola vez. La clave lleva la fecha: si se cambia, se empieza de nuevo.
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
  /** Terremotos, tsunamis y alertas de la JMA durante el viaje (sin dato = sí). */
  alertas?: boolean;
}

export interface ObjetivoAviso {
  /** Id completo de la fila (con el viaje delante salvo en Japón). */
  id: string;
  clase: 'reserva' | 'elemento';
  titulo: string;
  /** Con hora: el instante (venta de una reserva, fecha+hora de un elemento). */
  instante?: Date;
  /** Sin hora: el día ('AAAA-MM-DD'). */
  dia?: string;
  /** Recordar cada día después. */
  recordar: boolean;
  /** Pasado este día ('AAAA-MM-DD') ya no se recuerda (el día de uso de una reserva). */
  hasta?: string;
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

/** Dónde se abre al tocar el aviso: `/reserva/<id sin viaje>?viaje=<viaje>` (o `/elemento/…`). */
export function urlDe(id: string, clase: ObjetivoAviso['clase'] = 'reserva'): string {
  const ruta = clase === 'reserva' ? 'reserva' : 'elemento';
  const i = id.indexOf(':');
  return i < 0 ? `/${ruta}/${encodeURIComponent(id)}?viaje=japon` : `/${ruta}/${encodeURIComponent(id.slice(i + 1))}?viaje=${encodeURIComponent(id.slice(0, i))}`;
}
export const urlDeReserva = (id: string) => urlDe(id, 'reserva');

type ClaveTexto = TipoAviso | 'v1SinHora' | 'v0SinHora';
const TEXTOS: Record<ObjetivoAviso['clase'], Record<Idioma, Partial<Record<ClaveTexto, string>>>> = {
  reserva: {
    es: {
      v3: 'Sale a la venta en 3 días: {cuando}.',
      v1: 'Sale a la venta mañana a las {hora}.',
      v0: 'Sale hoy a la venta a las {hora}.',
      v15: 'Sale a la venta en 15 minutos ({hora}).',
      diario: 'Sigue sin comprar (salió a la venta el {fecha}). Márcala como hecha o descártala y dejará de avisar.',
    },
    en: {
      v3: 'Goes on sale in 3 days: {cuando}.',
      v1: 'Goes on sale tomorrow at {hora}.',
      v0: 'Goes on sale today at {hora}.',
      v15: 'Goes on sale in 15 minutes ({hora}).',
      diario: 'Still not bought (it went on sale on {fecha}). Mark it as done or discard it to stop this reminder.',
    },
  },
  elemento: {
    es: {
      v3: 'Es en 3 días: {cuando}.',
      v1: 'Es mañana a las {hora}.',
      v1SinHora: 'Es mañana.',
      v0: 'Es hoy a las {hora}.',
      v0SinHora: 'Es hoy.',
      v15: 'Es en 15 minutos ({hora}).',
      diario: 'Sigue sin hacer (era el {fecha}). Márcalo como hecho y dejará de avisar.',
    },
    en: {
      v3: 'In 3 days: {cuando}.',
      v1: 'Tomorrow at {hora}.',
      v1SinHora: 'Tomorrow.',
      v0: 'Today at {hora}.',
      v0SinHora: 'Today.',
      v15: 'In 15 minutes ({hora}).',
      diario: 'Still not done (it was on {fecha}). Mark it as done to stop this reminder.',
    },
  },
};
const PRUEBA: Record<Idioma, string> = { es: 'Así te llegarán los avisos.', en: 'This is how reminders will look.' };

const rellenar = (texto: string, valores: Record<string, string>) => texto.replace(/\{(\w+)\}/g, (_, k: string) => valores[k] ?? '');

function cuerpo(tipo: TipoAviso, o: ObjetivoAviso, s: Suscripcion): string {
  const locale = s.idioma === 'en' ? 'en-GB' : 'es-ES';
  // Sin hora, el día es de calendario: se formatea tal cual (en UTC, a mediodía, para que no cambie de día).
  const cuandoEs = o.instante ?? new Date(`${o.dia}T12:00:00Z`);
  const zona = o.instante ? s.zona : 'UTC';
  const f = (opciones: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: zona, ...opciones }).format(cuandoEs);
  const hora = o.instante ? f({ hour: '2-digit', minute: '2-digit' }) : '';
  const fecha = f({ day: 'numeric', month: 'short' });
  const cuando = o.instante ? f({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : f({ weekday: 'short', day: 'numeric', month: 'short' });
  const textos = TEXTOS[o.clase][s.idioma];
  const clave: ClaveTexto = !o.instante && (tipo === 'v1' || tipo === 'v0') ? `${tipo}SinHora` : tipo;
  return rellenar(textos[clave] ?? textos[tipo] ?? '', { hora, fecha, cuando });
}

export function avisoDePrueba(s: Pick<Suscripcion, 'idioma'>): { titulo: string; cuerpo: string; url: string } {
  return { titulo: 'Alba Viajera', cuerpo: PRUEBA[s.idioma], url: '/hoy' };
}

/** Los avisos que tocan ahora para este móvil y aún no se han mandado. */
export function avisosQueTocan(s: Suscripcion, objetivos: ObjetivoAviso[], ahora: Date, enviados: ReadonlySet<string>): Aviso[] {
  const hoy = enZona(ahora, s.zona);
  const yaEsLaHora = hoy.hora >= s.hora;
  const avisos: Aviso[] = [];

  for (const o of objetivos) {
    if (!o.instante && !o.dia) continue;
    const cuando = o.instante ? enZona(o.instante, s.zona) : { fecha: o.dia!, hora: '' };
    const faltan = diasHasta(hoy.fecha, cuando.fecha);
    const base = `${s.id}|${o.id}|${o.instante ? o.instante.toISOString() : o.dia}`;
    const tipos: { tipo: TipoAviso; clave: string }[] = [];

    if (yaEsLaHora && faltan === 3) tipos.push({ tipo: 'v3', clave: `${base}|v3` });
    if (yaEsLaHora && faltan === 1) tipos.push({ tipo: 'v1', clave: `${base}|v1` });
    if (o.instante) {
      const quedanMs = o.instante.getTime() - ahora.getTime();
      // El del mismo día solo si aún falta más que para el de 15 minutos (para no mandar los dos a la vez).
      if (yaEsLaHora && faltan === 0 && cuando.hora > s.hora && quedanMs > MINUTOS_ANTES * 60_000) tipos.push({ tipo: 'v0', clave: `${base}|v0` });
      if (quedanMs > 0 && quedanMs <= MINUTOS_ANTES * 60_000) tipos.push({ tipo: 'v15', clave: `${base}|v15` });
    } else if (yaEsLaHora && faltan === 0) {
      tipos.push({ tipo: 'v0', clave: `${base}|v0` });
    }
    const pasado = o.hasta !== undefined && o.hasta < hoy.fecha;
    if (yaEsLaHora && faltan < 0 && o.recordar && s.diarios && !pasado) tipos.push({ tipo: 'diario', clave: `${base}|d${hoy.fecha}` });

    for (const { tipo, clave } of tipos) {
      if (enviados.has(clave)) continue;
      avisos.push({ clave, tipo, titulo: o.titulo, cuerpo: cuerpo(tipo, o, s), url: urlDe(o.id, o.clase) });
    }
  }
  return avisos;
}
