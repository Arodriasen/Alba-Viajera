import { useEffect } from 'react';

import { ubicar } from '@/infrastructure/clima';

import { useAlba } from './AlbaViajera';

/** Ciudades ya buscadas en esta sesión (para no repetir la búsqueda si no se encuentra). */
const buscadas = new Set<string>();

/**
 * En un viaje a Japón, las ciudades de Ajustes → Ciudades que no tienen prefectura la buscan (Open-Meteo, en japonés) y la
 * guardan en el viaje: así el Worker sabe dónde estáis para las alertas de terremotos y de la JMA (server/alertas.ts).
 * No toca nada de lo que ya tenga la ciudad. Sin conexión, se intenta en otra ocasión.
 */
export function useCompletarCiudades() {
  const { config, viaje } = useAlba();
  useEffect(() => {
    if (config.pais !== 'JP') return;
    const faltan = config.ciudades.filter((c) => !c.pref && !buscadas.has(`${viaje.id}:${c.nombre}`));
    if (!faltan.length) return;
    let vigente = true;
    void (async () => {
      const halladas: { nombre: string; pref: string; lat: number; lon: number }[] = [];
      for (const c of faltan) {
        // Sin la posición, para que la busque por el nombre (y saque la prefectura).
        const u = await ubicar({ ...c, lat: undefined, lon: undefined }, 'JP');
        if (u) buscadas.add(`${viaje.id}:${c.nombre}`);
        if (u?.pref) halladas.push({ nombre: c.nombre, pref: u.pref, lat: u.lat, lon: u.lon });
      }
      if (!vigente || !halladas.length) return;
      const actual = await viaje.config();
      await viaje.guardarConfig({
        ...actual,
        ciudades: actual.ciudades.map((c) => {
          const h = !c.pref && halladas.find((x) => x.nombre === c.nombre);
          return h ? { ...c, pref: h.pref, lat: c.lat ?? h.lat, lon: c.lon ?? h.lon } : c;
        }),
      });
    })().catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [config, viaje]);
}
