/**
 * Worker «albaviajera-avisos»: cada 5 minutos mira qué reservas salen a la venta y avisa a los móviles
 * (Web Push). Comparte la base de datos D1 con la app. Ver server/avisos.ts y avisos/wrangler.toml.
 */
import { clavesVapid } from '../server/avisosClaves';
import { mandarAvisos } from '../server/avisosEnvio';
import { enviarPush } from '../server/webPush';

interface EnvAvisos {
  DB: D1Database;
  VAPID_PUBLICA?: string;
  VAPID_PRIVADA?: string;
}

export default {
  async scheduled(_evento: ScheduledController, env: EnvAvisos): Promise<void> {
    const claves = clavesVapid(env);
    if (!claves) {
      console.error('Faltan las claves VAPID (VAPID_PUBLICA en wrangler.toml y el secreto VAPID_PRIVADA).');
      return;
    }
    const r = await mandarAvisos(env.DB, (destino, contenido) => enviarPush(destino, contenido, claves));
    if (r.enviados || r.caducadas || r.errores) console.log('Avisos', r);
  },
} satisfies ExportedHandler<EnvAvisos>;
