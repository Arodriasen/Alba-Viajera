import { avisoDePrueba } from '../../../server/avisos';
import { clavesVapid } from '../../../server/avisosClaves';
import { borrarSuscripcion, suscripcionPorEndpoint } from '../../../server/avisosEnvio';
import { error, json } from '../../../server/http';
import { enviarPush } from '../../../server/webPush';
import type { Env } from '../../env';

/** POST { endpoint } → manda un aviso de prueba a este móvil (tiene que estar apuntado). */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const claves = clavesVapid(env);
  if (!claves) return error('Los avisos aún no están configurados en el servidor', 503);
  const cuerpo = (await request.json().catch(() => undefined)) as { endpoint?: unknown } | undefined;
  if (typeof cuerpo?.endpoint !== 'string') return error('Falta el endpoint', 400);
  const s = await suscripcionPorEndpoint(env.DB, cuerpo.endpoint);
  if (!s) return error('Este móvil no tiene los avisos activados', 404);
  const a = avisoDePrueba(s);
  const r = await enviarPush(s, { titulo: a.titulo, cuerpo: a.cuerpo, url: a.url, etiqueta: 'prueba' }, claves);
  if (r === 'caducada') {
    await borrarSuscripcion(env.DB, s.endpoint);
    return error('El móvil ya no acepta avisos: vuelve a activarlos', 410);
  }
  if (r === 'error') return error('No se ha podido mandar el aviso', 500);
  return json({ ok: true });
};
