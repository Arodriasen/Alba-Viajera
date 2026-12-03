import { idiomaActual } from '@/domain/i18n';

import { apuntarAvisos, claveAvisos, probarAviso, quitarAvisos } from './api';

/**
 * Avisos en este móvil (Web Push). En iPhone solo con la app instalada en la pantalla de inicio (iOS 16.4+).
 * La hora de los avisos y los recordatorios diarios son de cada móvil (localStorage), no del viaje.
 */

export interface PreferenciasAvisos {
  /** "HH:MM" en la hora de este móvil. */
  hora: string;
  /** Recordar cada día lo que sigue sin comprar después de la venta. */
  diarios: boolean;
  /** Terremotos, tsunamis y alertas serias de la JMA durante el viaje (con la app cerrada). */
  alertas: boolean;
}

export type EstadoAvisos =
  | { tipo: 'noSoportado'; instalar: boolean }
  | { tipo: 'bloqueado' }
  | { tipo: 'apagado' }
  | { tipo: 'activo'; endpoint: string };

const CLAVE_PREF = 'avisos.preferencias';
const CLAVE_ULTIMO = 'avisos.enviado';
const POR_DEFECTO: PreferenciasAvisos = { hora: '10:00', diarios: true, alertas: true };

export function preferenciasAvisos(): PreferenciasAvisos {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE_PREF) ?? '{}') as Partial<PreferenciasAvisos>;
    return {
      hora: typeof p.hora === 'string' && /^\d{2}:\d{2}$/.test(p.hora) ? p.hora : POR_DEFECTO.hora,
      diarios: typeof p.diarios === 'boolean' ? p.diarios : POR_DEFECTO.diarios,
      alertas: typeof p.alertas === 'boolean' ? p.alertas : POR_DEFECTO.alertas,
    };
  } catch {
    return POR_DEFECTO;
  }
}

function guardarPreferencias(p: PreferenciasAvisos) {
  try {
    localStorage.setItem(CLAVE_PREF, JSON.stringify(p));
  } catch {
    // Sin almacenamiento: vale para esta vez.
  }
}

const instalada = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const soportados = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function suscripcionActual(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export async function estadoAvisos(): Promise<EstadoAvisos> {
  // En iPhone, Safari normal no tiene PushManager: solo la app instalada.
  if (!soportados()) return { tipo: 'noSoportado', instalar: !instalada() };
  if (Notification.permission === 'denied') return { tipo: 'bloqueado' };
  const s = Notification.permission === 'granted' ? await suscripcionActual() : null;
  return s ? { tipo: 'activo', endpoint: s.endpoint } : { tipo: 'apagado' };
}

function datos(s: PushSubscription, p: PreferenciasAvisos) {
  return { suscripcion: s.toJSON(), zona: Intl.DateTimeFormat().resolvedOptions().timeZone, hora: p.hora, idioma: idiomaActual(), diarios: p.diarios, alertas: p.alertas };
}

async function apuntar(s: PushSubscription, p: PreferenciasAvisos) {
  const d = datos(s, p);
  await apuntarAvisos(d);
  try {
    localStorage.setItem(CLAVE_ULTIMO, JSON.stringify([d.suscripcion.endpoint, d.zona, d.hora, d.idioma, d.diarios, d.alertas]));
  } catch {
    // Sin almacenamiento: se volverá a mandar la próxima vez.
  }
}

/** Pide permiso (tiene que ser al tocar un botón) y apunta este móvil en el servidor. */
export async function activarAvisos(p: PreferenciasAvisos): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('permiso');
  const clave = await claveAvisos();
  if (!clave) throw new Error('sinConfigurar');
  const reg = await navigator.serviceWorker.ready;
  const s =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64Url(clave) }));
  guardarPreferencias(p);
  await apuntar(s, p);
}

export async function cambiarPreferencias(p: PreferenciasAvisos): Promise<void> {
  guardarPreferencias(p);
  const s = await suscripcionActual();
  if (s) await apuntar(s, p);
}

export async function desactivarAvisos(): Promise<void> {
  const s = await suscripcionActual();
  if (!s) return;
  await quitarAvisos(s.endpoint);
  await s.unsubscribe();
}

export async function avisoDePrueba(): Promise<void> {
  const s = await suscripcionActual();
  if (!s) throw new Error('apagado');
  await probarAviso(s.endpoint);
}

/**
 * Al abrir la app: si este móvil tiene avisos y ha cambiado su zona horaria (al llegar a Japón) o el idioma,
 * se lo dice al servidor para que los avisos lleguen a su hora y en su idioma. Sin red no pasa nada.
 */
export async function avisosAlDia(): Promise<void> {
  if (!soportados() || Notification.permission !== 'granted') return;
  const s = await suscripcionActual();
  if (!s) return;
  const p = preferenciasAvisos();
  const d = datos(s, p);
  if (localStorage.getItem(CLAVE_ULTIMO) === JSON.stringify([d.suscripcion.endpoint, d.zona, d.hora, d.idioma, d.diarios, d.alertas])) return;
  await apuntar(s, p);
}

function deBase64Url(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
