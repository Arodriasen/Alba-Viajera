import { error, json } from '../../../server/http';
import { PARQUES_QUEUE_TIMES, esperasDeQueueTimes } from '../../../server/queueTimes';
import type { Env } from '../../env';

/** GET /api/esperas/tdl|tds|usj → { esperas } de Queue-Times.com (respaldo de ThemeParks.wiki). */
export const onRequestGet: PagesFunction<Env> = async ({ params }) => {
  const id = PARQUES_QUEUE_TIMES[String(params.parque)];
  if (!id) return error('Parque desconocido', 404);
  try {
    const r = await fetch(`https://queue-times.com/parks/${id}/queue_times.json`, { cf: { cacheTtl: 60, cacheEverything: true } });
    if (!r.ok) return error(`Queue-Times respondió ${r.status}`, 502);
    return json({ esperas: esperasDeQueueTimes(await r.json()) });
  } catch (e) {
    console.error(e);
    return error('No se ha podido consultar Queue-Times', 502);
  }
};
