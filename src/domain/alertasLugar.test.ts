import { ciudadesDeLaFecha, ciudadesSinAlertas, lugarDeAlertas, lugaresDeAlertas, mismaCiudad, OFICINAS_JMA } from './alertasLugar';
import { PLANTILLA_JAPON_2027 } from './plantillas';
import type { Alojamiento } from './viaje';

const hotel = (id: string, ciudad: string, entrada: string, salida: string, estado: Alojamiento['estado'] = 'reservado'): Alojamiento => ({ id, nombre: id, ciudad, entrada, salida, estado });
const config = { ...PLANTILLA_JAPON_2027, ciudades: [...PLANTILLA_JAPON_2027.ciudades, { nombre: 'Hakone', kanji: '箱', color: '#000000' }, { nombre: 'Kamakura', kanji: '鎌', color: '#000000', pref: '神奈川県' }] };

describe('dónde estáis cada día (alertas)', () => {
  it('compara nombres sin mayúsculas, acentos ni paréntesis', () => {
    expect(mismaCiudad('Kioto', ' kioto ')).toBe(true);
    expect(mismaCiudad('Naha (Okinawa)', 'naha')).toBe(true);
    expect(mismaCiudad('Tokyo', 'Tokio')).toBe(false);
  });

  it('se actualiza con el itinerario: el hotel cambiado o cancelado cuenta (o deja de contar)', () => {
    const osaka = [hotel('glanz', 'Osaka', '2027-01-22', '2027-01-25')];
    expect(ciudadesDeLaFecha(config, '2027-01-23', undefined, osaka).map((c) => c.nombre)).toEqual(['Osaka']);
    // Cambiado por uno en Kobe (que no está en Ciudades): sale, pero sin configuración.
    const kobe = [hotel('kobe', 'Kobe', '2027-01-22', '2027-01-25')];
    expect(ciudadesDeLaFecha(config, '2027-01-23', undefined, kobe)).toEqual([{ nombre: 'Kobe', ciudad: undefined }]);
    // Cancelado: no cuenta.
    expect(ciudadesDeLaFecha(config, '2027-01-23', undefined, [hotel('glanz', 'Osaka', '2027-01-22', '2027-01-25', 'cancelado')])).toEqual([]);
  });

  it('con prefectura avisa (sin zona exacta, por la oficina de la prefectura); sin ella, se dice', () => {
    expect(lugarDeAlertas(config.ciudades.find((c) => c.nombre === 'Kamakura')!)).toEqual({ ciudad: 'Kamakura', pref: '神奈川県', oficina: '140000', zona: undefined });
    expect(lugarDeAlertas(config.ciudades.find((c) => c.nombre === 'Hakone')!)).toBeUndefined();
    const h = [hotel('a', 'Hakone', '2027-01-20', '2027-01-21'), hotel('b', 'Kamakura', '2027-01-21', '2027-01-22')];
    expect(ciudadesSinAlertas(config, '2027-01-20', undefined, h)).toEqual(['Hakone']);
    expect(lugaresDeAlertas(config, '2027-01-21', undefined, h).map((l) => l.ciudad)).toEqual(['Kamakura']);
    // Fuera del viaje, nada que avisar ni que decir.
    expect(ciudadesSinAlertas(config, '2026-12-20', undefined, h)).toEqual([]);
    expect(Object.keys(OFICINAS_JMA)).toHaveLength(47);
  });
});
