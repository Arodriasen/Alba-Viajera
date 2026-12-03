/**
 * Viajes de partida (TypeScript puro): el de Japón 2027, que es el primero de la app, y el viaje en blanco que sirve de base
 * a cualquier viaje nuevo. Ninguna función del dominio los usa por su cuenta: la configuración siempre se pasa de fuera.
 */

import type { ConfigViaje, InfoVuelo } from './config';
import { japonEn, JAPON_2027 } from './modulos';
import { VIAJEROS_POR_DEFECTO } from './viajeros';
import { apartadosPorDefecto, TODOS_LOS_APARTADOS } from './viajes';

export const VUELO_VACIO: InfoVuelo = { numero: '', aerolinea: '', terminal: '' };

/** El viaje a Japón (11 ene – 2 feb 2027): lo que sale si no hay ajustes guardados y de lo que se completa lo que falte. */
export const PLANTILLA_JAPON_2027: ConfigViaje = {
  destino: 'Japón',
  nombre: '',
  pais: 'JP',
  moneda: 'JPY',
  zona: 'Asia/Tokyo',
  zonaOrigen: 'Europe/Madrid',
  salida: { pais: 'ES', ciudad: 'Madrid' },
  idiomaOrigen: 'es',
  idiomaDestino: 'ja',
  simbolo: '日本',
  color: '#c73e2f',
  apartados: TODOS_LOS_APARTADOS,
  listas: [],
  viajeros: VIAJEROS_POR_DEFECTO,
  inicio: '2027-01-11',
  fin: '2027-02-02',
  horaSalida: '20:20',
  vueltaFecha: '2027-02-01',
  horaVuelta: '22:10',
  vuelos: { ida: VUELO_VACIO, vuelta: VUELO_VACIO, facturacionHoras: 24 },
  modulos: { japon: JAPON_2027 },
  ciudades: [
    { nombre: 'Tokio', kanji: '東京', color: '#2d4b73', lat: 35.7148, lon: 139.7967, pref: '東京都', zona: '130010' },
    { nombre: 'Nikko', kanji: '日光', color: '#4f7a4a', lat: 36.75, lon: 139.5986, pref: '栃木県', zona: '090020' },
    { nombre: 'Osaka', kanji: '大阪', color: '#c8641f', lat: 34.6687, lon: 135.5013, pref: '大阪府', zona: '270000' },
    { nombre: 'Kioto', kanji: '京都', color: '#7a4e8c', lat: 34.9858, lon: 135.7588, pref: '京都府', zona: '260010' },
    { nombre: 'Hiroshima', kanji: '広島', color: '#2f7f86', lat: 34.3853, lon: 132.4553, pref: '広島県', zona: '340010' },
    { nombre: 'Nara', kanji: '奈良', color: '#8c6a43', lat: 34.6851, lon: 135.8048, pref: '奈良県', zona: '290010' },
  ],
};

/**
 * Un viaje sin nada de ningún sitio: la base de «Nuevo viaje», que luego pone destino, país, fechas… El módulo de Japón
 * va con la fecha de salida (por si se elige Japón) y sin viajeros: quien llama pone los suyos.
 */
export function plantillaEnBlanco(inicio: string): ConfigViaje {
  return {
    destino: '',
    nombre: '',
    pais: 'ES',
    moneda: 'EUR',
    zona: 'Europe/Madrid',
    zonaOrigen: 'Europe/Madrid',
    salida: { pais: 'ES', ciudad: 'Madrid' },
    idiomaOrigen: 'es',
    idiomaDestino: 'es',
    simbolo: '✈️',
    color: PLANTILLA_JAPON_2027.color,
    apartados: apartadosPorDefecto('ES'),
    listas: [],
    viajeros: [],
    inicio,
    fin: inicio,
    horaSalida: '10:00',
    vueltaFecha: inicio,
    horaVuelta: '18:00',
    vuelos: { ida: VUELO_VACIO, vuelta: VUELO_VACIO, facturacionHoras: PLANTILLA_JAPON_2027.vuelos.facturacionHoras },
    modulos: { japon: japonEn(inicio) },
    ciudades: [],
  };
}
