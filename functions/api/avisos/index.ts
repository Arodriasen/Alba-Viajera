import { borrarSuscripcion, guardarSuscripcion, PeticionSuscripcion } from '../../../server/avisosEnvio';
import { error, json } from '../../../server/http';
import type { Env } from '../../env';

/** GET → { clave }: la clave pública VAPID para suscribirse (null si los avisos aún no están configurados). */
export const onRequestGet: PagesFunction<Env> = async ({ env }) => json({ clave: env.VAPID_PUBLICA ?? null });

/** POST { suscripcion, zona, hora, idioma, diarios } → apunta (o actualiza) este móvil. */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const p = PeticionSuscripcion.safeParse(await request.json().catch(() => undefined));
  if (!p.success) return error('Suscripción no válida', 400);
  await guardarSuscripcion(env.DB, p.data);
  return json({ ok: true });
};

/** DELETE { endpoint } → deja de avisar a este móvil. */
export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  const cuerpo = (await request.json().catch(() => undefined)) as { endpoint?: unknown } | undefined;
  if (typeof cuerpo?.endpoint !== 'string') return error('Falta el endpoint', 400);
  await borrarSuscripcion(env.DB, cuerpo.endpoint);
  return json({ ok: true });
};
