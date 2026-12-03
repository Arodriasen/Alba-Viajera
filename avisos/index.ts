/**
 * Worker «albaviajera-avisos» (cada minuto). Cada 5 minutos, las reservas y apartados que avisan (server/avisos.ts);
 * cada minuto, si hay un viaje a Japón en curso, terremotos y tsunamis, y cada 10 las alertas de la JMA (server/alertas.ts).
 * Comparte la base de datos D1 con la app. Ver avisos/wrangler.toml.
 */
import { clavesVapid } from '../server/avisosClaves';
import { mandarAlertas, mandarAvisos } from '../server/avisosEnvio';
import { enviarPush } from '../server/webPush';

interface EnvAvisos {
  DB: D1Database;
  VAPID_PUBLICA?: string;
  VAPID_PRIVADA?: string;
}

export default {
  async scheduled(evento: ScheduledController, env: EnvAvisos): Promise<void> {
    const claves = clavesVapid(env);
    if (!claves) {
      console.error('Faltan las claves VAPID (VAPID_PUBLICA en wrangler.toml y el secreto VAPID_PRIVADA).');
      return;
    }
    const enviar = (destino: Parameters<typeof enviarPush>[0], contenido: object) => enviarPush(destino, contenido, claves);
    const ahora = new Date(evento.scheduledTime);
    const minuto = ahora.getUTCMinutes();
    if (minuto % 5 === 0) {
      const r = await mandarAvisos(env.DB, enviar, ahora);
      if (r.enviados || r.caducadas || r.errores) console.log('Avisos', r);
    }
    const pedir = async (url: string) => {
      const r = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(`${url} respondió ${r.status}`);
      return r.json();
    };
    const a = await mandarAlertas(env.DB, enviar, pedir, ahora, minuto % 10 === 0);
    if (a.eventos || a.enviados || a.errores) console.log('Alertas', a);
  },
} satisfies ExportedHandler<EnvAvisos>;
