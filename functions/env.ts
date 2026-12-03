import type { EnvAcceso } from '../server/acceso';

export interface Env extends EnvAcceso {
  DB: D1Database;
  /** Workers AI (traducción de las frases). */
  AI: Ai;
  /** Clave pública VAPID de los avisos (wrangler.toml, [vars]). */
  VAPID_PUBLICA?: string;
  /** Clave privada VAPID (secreto: `wrangler pages secret put VAPID_PRIVADA`). Solo para el aviso de prueba. */
  VAPID_PRIVADA?: string;
}
