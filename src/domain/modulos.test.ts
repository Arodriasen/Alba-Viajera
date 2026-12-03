import { describe, expect, it } from 'vitest';

import { leerConfig, serializarConfig } from './config';
import { japonEn, JAPON_2027, leerJapon } from './modulos';
import { PLANTILLA_JAPON_2027, plantillaEnBlanco } from './plantillas';
import { apartadosDe, apartadosPorDefecto, nombreApartado, APARTADOS } from './viajes';

describe('módulo de Japón en la configuración', () => {
  it('un viaje guardado antes de los módulos trae JR Pass y parques sueltos en la raíz', () => {
    const c = leerConfig(JSON.stringify({ jrPass: { inicio: '2027-01-15', dias: 14 }, parques: { tdl: { fecha: '2027-01-16', primero: 'Ir al fondo' } } }));
    expect(c.modulos.japon.jrPass).toEqual({ inicio: '2027-01-15', dias: 14 });
    expect(c.modulos.japon.parques.tdl).toEqual({ fecha: '2027-01-16', primero: 'Ir al fondo' });
    expect(c.modulos.japon.parques.tds).toEqual(JAPON_2027.parques.tds);
  });

  it('si hay módulo, manda sobre lo suelto de la raíz', () => {
    const c = leerConfig(
      JSON.stringify({ jrPass: { inicio: '2027-01-01', dias: 7 }, modulos: { japon: { jrPass: { inicio: '2027-01-20', dias: 21 } } } }),
    );
    expect(c.modulos.japon.jrPass).toEqual({ inicio: '2027-01-20', dias: 21 });
  });

  it('lo que no vale se cambia por lo de serie', () => {
    expect(leerJapon({ modulos: { japon: { jrPass: { inicio: 'ayer', dias: 99 }, parques: { usj: { fecha: 3 } } } } }, JAPON_2027)).toEqual(JAPON_2027);
  });

  it('guardar y leer devuelve lo mismo', () => {
    const c = { ...PLANTILLA_JAPON_2027, modulos: { japon: { ...JAPON_2027, jrPass: { inicio: '2027-01-23', dias: 14 } } } };
    expect(leerConfig(serializarConfig(c))).toEqual(c);
  });

  it('se escribe también suelto en la raíz para los móviles sin actualizar, y un móvil viejo no lo pierde', () => {
    const c = { ...PLANTILLA_JAPON_2027, modulos: { japon: { ...JAPON_2027, jrPass: { inicio: '2027-01-23', dias: 14 } } } };
    const crudo = JSON.parse(serializarConfig(c));
    expect(crudo.jrPass).toEqual({ inicio: '2027-01-23', dias: 14 });
    expect(crudo.parques).toEqual(JAPON_2027.parques);
    // Un móvil viejo guarda sin `modulos` ni `viajeros`: al leerlo aquí, el JR Pass sigue siendo el suyo.
    const { modulos: _m, viajeros: _v, ...deViejo } = crudo;
    const leido = leerConfig(JSON.stringify({ ...deViejo, jrPass: { inicio: '2027-01-24', dias: 7 } }));
    expect(leido.modulos.japon.jrPass).toEqual({ inicio: '2027-01-24', dias: 7 });
  });

  it('Japón en otra fecha pone todo ese día', () => {
    const j = japonEn('2028-03-01');
    expect(j.jrPass).toEqual({ inicio: '2028-03-01', dias: 7 });
    expect(j.parques.usj.fecha).toBe('2028-03-01');
    expect(j.parques.usj.primero).toBe(JAPON_2027.parques.usj.primero);
  });
});

describe('plantillas', () => {
  it('el viaje en blanco no arrastra nada de Japón ni de Alba', () => {
    const b = plantillaEnBlanco('2028-05-10');
    expect(b.pais).toBe('ES');
    expect(b.ciudades).toEqual([]);
    expect(b.viajeros).toEqual([]);
    expect(b.destino).toBe('');
    expect(b.inicio).toBe('2028-05-10');
    expect(b.fin).toBe('2028-05-10');
    expect(b.apartados).not.toContain('parques');
    expect(b.modulos.japon.jrPass.inicio).toBe('2028-05-10');
  });

  it('el de Japón 2027 es el viaje de siempre, con Alba', () => {
    expect(PLANTILLA_JAPON_2027.inicio).toBe('2027-01-11');
    expect(PLANTILLA_JAPON_2027.viajeros.map((v) => v.nombre)).toEqual(['Alba']);
    expect(PLANTILLA_JAPON_2027.apartados).toHaveLength(9);
  });

  it('el nombre del viaje es opcional y se recorta', () => {
    expect(leerConfig(JSON.stringify({ nombre: '  Luna de miel ' })).nombre).toBe('Luna de miel');
    expect(leerConfig(JSON.stringify({ nombre: 3 })).nombre).toBe('');
    expect(leerConfig(undefined).nombre).toBe('');
  });

  it('sin ajustes guardados sale el viaje de Japón', () => {
    expect(leerConfig(undefined)).toEqual(PLANTILLA_JAPON_2027);
  });
});

describe('apartados por país', () => {
  it('los de Japón solo salen en Japón; el resto en cualquier país', () => {
    expect(apartadosDe('JP')).toHaveLength(APARTADOS.length);
    expect(apartadosDe('IT').every((a) => !a.paises)).toBe(true);
    expect(apartadosPorDefecto('IT')).toEqual(['reservas', 'presupuesto', 'tiempo', 'album', 'frases']);
  });

  it('el apartado de parques lleva el nombre de quien los usa', () => {
    const parques = APARTADOS.find((a) => a.id === 'parques')!;
    expect(nombreApartado(parques, [{ id: 'alba', nombre: 'Alba', altura: 87 }])).toBe('Parques con Alba');
    expect(nombreApartado(parques, [])).toBe('Parques');
    expect(nombreApartado(APARTADOS[0], [])).toBe(APARTADOS[0].nombre);
  });
});
