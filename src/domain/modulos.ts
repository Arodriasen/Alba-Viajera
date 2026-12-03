/**
 * Módulos por destino (TypeScript puro). El núcleo de la app (días, hoteles, reservas, gastos, listas…) vale para cualquier
 * viaje; lo que solo tiene sentido en un país vive en su módulo, dentro de `config.modulos`. Hoy solo hay el de Japón
 * (JR Pass y parques). Qué apartados de la app lo usan lo dice `APARTADOS[].paises` (src/domain/viajes.ts).
 */

import { fecha, objeto, texto } from './lectura';

export type IdParque = 'tdl' | 'tds' | 'usj';

export interface ParqueConfig {
  fecha: string;
  /** Lo primero que hay que hacer al entrar. */
  primero: string;
}

export interface ConfigJapon {
  /** JR Pass: primer día y cuántos días vale. */
  jrPass: { inicio: string; dias: number };
  /** Día y consejo de "Al entrar" de cada parque. */
  parques: Record<IdParque, ParqueConfig>;
}

export interface Modulos {
  japon: ConfigJapon;
}

export const ID_PARQUES: IdParque[] = ['tdl', 'tds', 'usj'];

/** Lo de Japón del viaje de serie (Japón 2027) y de los viajes nuevos (con la fecha de salida en vez de la de 2027). */
export const JAPON_2027: ConfigJapon = {
  jrPass: { inicio: '2027-01-22', dias: 7 },
  parques: {
    tdl: {
      fecha: '2027-01-14',
      primero: 'Nada más entrar, desde la app: Standby Pass o DPA de Pooh’s Hunny Hunt y/o La Bella y la Bestia.',
    },
    tds: {
      fecha: '2027-01-20',
      primero: 'Nada más entrar, desde la app: Standby Pass de Fantasy Springs (Frozen o Rapunzel). Se agota rápido.',
    },
    usj: {
      fecha: '2027-01-25',
      primero: 'Nada más entrar, desde la app: Area Timed Entry de Super Nintendo World (gratis). Probad con los dos móviles.',
    },
  },
};

export function japonEn(inicio: string): ConfigJapon {
  return {
    jrPass: { inicio, dias: JAPON_2027.jrPass.dias },
    parques: Object.fromEntries(ID_PARQUES.map((id) => [id, { ...JAPON_2027.parques[id], fecha: inicio }])) as Record<IdParque, ParqueConfig>,
  };
}

/**
 * Lee el módulo de Japón del JSON de un viaje. Los viajes guardados antes de los módulos lo traen suelto en la raíz
 * (`jrPass` y `parques`): se leen de ahí si no hay `modulos.japon`.
 */
export function leerJapon(raiz: Record<string, unknown>, base: ConfigJapon): ConfigJapon {
  const modulo = objeto(objeto(raiz.modulos).japon);
  const fuente = Object.keys(modulo).length ? modulo : raiz;
  const jr = objeto(fuente.jrPass);
  const parques = objeto(fuente.parques);
  const dias = typeof jr.dias === 'number' && jr.dias >= 1 && jr.dias <= 30 ? Math.round(jr.dias) : base.jrPass.dias;
  return {
    jrPass: { inicio: fecha(jr.inicio, base.jrPass.inicio), dias },
    parques: Object.fromEntries(
      ID_PARQUES.map((id) => {
        const p = objeto(parques[id]);
        return [id, { fecha: fecha(p.fecha, base.parques[id].fecha), primero: texto(p.primero, base.parques[id].primero) }];
      }),
    ) as Record<IdParque, ParqueConfig>,
  };
}
