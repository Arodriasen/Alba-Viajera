import { describe, expect, it } from 'vitest';
import { esperasDeQueueTimes } from './queueTimes';

describe('esperasDeQueueTimes', () => {
  it('junta zonas y sueltas, sin repetir, y solo da espera si está abierta', () => {
    const datos = {
      lands: [
        {
          rides: [
            { name: 'Pirates of the Caribbean', is_open: true, wait_time: 5 },
            { name: 'Swiss Family Treehouse', is_open: false, wait_time: 0 },
          ],
        },
      ],
      rides: [
        { name: 'Flight of the Hippogriff™', is_open: true, wait_time: 50 },
        { name: 'Pirates of the Caribbean', is_open: true, wait_time: 5 },
        { name: '', is_open: true },
      ],
    };
    expect(esperasDeQueueTimes(datos)).toEqual([
      { nombre: 'Pirates of the Caribbean', abierta: true, espera: 5 },
      { nombre: 'Swiss Family Treehouse', abierta: false, espera: undefined },
      { nombre: 'Flight of the Hippogriff™', abierta: true, espera: 50 },
    ]);
  });

  it('no revienta con una respuesta rara', () => {
    expect(esperasDeQueueTimes(null)).toEqual([]);
    expect(esperasDeQueueTimes({ lands: [{}] })).toEqual([]);
  });
});
