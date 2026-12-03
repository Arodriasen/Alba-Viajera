import { describe, expect, it } from 'vitest';

import { leerViajeros, tituloParques, VIAJEROS_POR_DEFECTO, viajeroDeParques } from './viajeros';

describe('leerViajeros', () => {
  it('sin lista guardada sale Alba con su altura de serie', () => {
    expect(leerViajeros(undefined)).toEqual(VIAJEROS_POR_DEFECTO);
  });

  it('sin lista guardada recoge la altura del ajuste de antes', () => {
    expect(leerViajeros(undefined, 91)).toEqual([{ id: 'alba', nombre: 'Alba', altura: 91 }]);
    expect(leerViajeros(undefined, 3)[0].altura).toBe(87);
  });

  it('lee la lista y se queda solo con lo que vale', () => {
    const v = leerViajeros([
      { id: 'a', nombre: ' Ana ', altura: 160.4 },
      { id: 'b', nombre: '' },
      { id: 'c', nombre: 'Leo', altura: 20 },
      'roto',
      null,
    ]);
    expect(v).toEqual([
      { id: 'a', nombre: 'Ana', altura: 160 },
      { id: 'c', nombre: 'Leo' },
    ]);
  });

  it('una lista vacía es válida (viaje sin viajeros apuntados)', () => {
    expect(leerViajeros([])).toEqual([]);
  });

  it('no repite ids', () => {
    const v = leerViajeros([
      { id: 'x', nombre: 'Uno' },
      { id: 'x', nombre: 'Dos' },
    ]);
    expect(new Set(v.map((p) => p.id)).size).toBe(2);
  });
});

describe('parques', () => {
  it('manda el primero que tenga altura', () => {
    const v = [
      { id: 'a', nombre: 'Ana' },
      { id: 'b', nombre: 'Leo', altura: 110 },
    ];
    expect(viajeroDeParques(v)?.nombre).toBe('Leo');
    expect(tituloParques(v)).toBe('Parques con Leo');
  });

  it('sin viajeros, solo «Parques»', () => {
    expect(viajeroDeParques([])).toBeUndefined();
    expect(tituloParques([])).toBe('Parques');
  });
});
