import { afterEach, describe, expect, it } from 'vitest';

import { euros } from './gastos';
import { detectarIdioma, ponerIdioma, t, tn } from './i18n';
import { fechaCorta, fechaLarga, restante } from './viaje';
import { tituloDelViaje } from './viajes';

afterEach(() => ponerIdioma('es'));

describe('t', () => {
  it('en español devuelve el texto tal cual y rellena los huecos', () => {
    expect(t('Hola')).toBe('Hola');
    expect(t('{n} días', { n: 3 })).toBe('3 días');
  });

  it('en inglés traduce, y si falta devuelve el español', () => {
    ponerIdioma('en');
    expect(t('Texto que no existe')).toBe('Texto que no existe');
    expect(t('{x} sin traducir', { x: 1 })).toBe('1 sin traducir');
  });

  it('tn elige singular o plural', () => {
    expect(tn(1, '{n} día', '{n} días')).toBe('1 día');
    expect(tn(2, '{n} día', '{n} días')).toBe('2 días');
  });
});

describe('detectarIdioma', () => {
  it('manda lo guardado y, si no, el navegador', () => {
    expect(detectarIdioma('en', 'es-ES')).toBe('en');
    expect(detectarIdioma('es', 'en-US')).toBe('es');
    expect(detectarIdioma(null, 'en-GB')).toBe('en');
    expect(detectarIdioma(null, 'ca-ES')).toBe('es');
    expect(detectarIdioma('fr', undefined)).toBe('es');
  });
});

describe('el inglés en el dominio', () => {
  it('fechas, cuenta atrás y dinero salen en inglés', () => {
    ponerIdioma('en');
    expect(fechaLarga('2027-01-14')).toBe('Thursday 14 January');
    expect(fechaCorta('2027-01-14')).toBe('14 Jan');
    expect(restante(3 * 86_400_000 + 4 * 3_600_000)).toBe('3 d 04 h');
    expect(euros(1250)).toBe('1,250 €');
    expect(tituloDelViaje('Japón')).toBe('Alba in Japón');
  });

  it('y vuelven al español al cambiar de idioma', () => {
    ponerIdioma('en');
    ponerIdioma('es');
    expect(fechaLarga('2027-01-14')).toBe('jueves 14 de enero');
    expect(euros(1250)).toBe('1.250 €');
  });
});
