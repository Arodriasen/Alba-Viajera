import type { ClavesVapid } from './webPush';

/** A quién avisan Apple/Google si algo va mal con nuestros avisos (el estándar pide "mailto:" o una web). */
export const CONTACTO_VAPID = 'https://albaviajera.pages.dev';

/** Las claves VAPID del entorno, o undefined si aún no están configuradas. */
export function clavesVapid(env: { VAPID_PUBLICA?: string; VAPID_PRIVADA?: string }): ClavesVapid | undefined {
  return env.VAPID_PUBLICA && env.VAPID_PRIVADA ? { publica: env.VAPID_PUBLICA, privada: env.VAPID_PRIVADA, contacto: CONTACTO_VAPID } : undefined;
}
