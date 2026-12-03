import {
  archivosDe,
  avisoDe,
  BASES_LISTA,
  fechaDe,
  leerListas,
  leerValores,
  listaDesdeBase,
  nuevoCampo,
  ordenarElementos,
  precioPropuesto,
  resumenElemento,
  resumirLista,
  tiposParaAnadir,
  type Elemento,
  type Lista,
} from './listas';

const base = (id: string) => BASES_LISTA.find((b) => b.id === id)!;
const el = (id: string, valores: Elemento['valores'], x: Partial<Elemento> = {}): Elemento => ({ id, lista: 'l', nombre: id, hecho: false, orden: 0, valores, ...x });

describe('apartados libres', () => {
  it('cada base trae sus campos; Compras usa las columnas de siempre', () => {
    const vuelos = listaDesdeBase(base('vuelos'), '#000000');
    expect(vuelos.campos.map((c) => c.tipo)).toEqual(['fecha', 'hora', 'hora', 'texto', 'texto', 'texto', 'texto', 'archivo']);
    expect(vuelos).toMatchObject({ nombre: 'Vuelos', conHecho: false, orden: 'fecha', icono: 'vuelos' });
    expect(vuelos.campos.every((c) => c.id.startsWith('c-'))).toBe(true);
    expect(listaDesdeBase(base('compras'), '#000000').campos.map((c) => c.id)).toEqual(['_precio', '_tienda', '_ciudad']);
    expect(listaDesdeBase(base('checklist'), '#000000').campos).toEqual([]);
    expect(listaDesdeBase(base('blanco'), '#000000').nombre).toBe('Nuevo apartado');
  });

  it('lee los campos sin fiarse y no deja repetir los de columna fija', () => {
    const [l] = leerListas([
      {
        id: 'l',
        nombre: 'Entradas',
        conHecho: false,
        orden: 'fecha',
        campos: [
          { id: 'c-a', nombre: ' Día ', tipo: 'fecha', avisar: true },
          { id: 'c-a', nombre: 'repe', tipo: 'texto' },
          { id: 'c-b', nombre: 'Asiento', tipo: 'opciones', opciones: ['Ventana', ' ', 7, 'Pasillo'] },
          { id: 'c-c', nombre: 'Mal', tipo: 'inventado' },
          { id: 'c-d', nombre: 'Ciudad', tipo: 'ciudad' },
          { id: '_precio', nombre: 'Precio', tipo: 'rango' },
          { id: 'malo', nombre: 'x', tipo: 'texto' },
        ],
      },
    ]);
    expect(l.campos).toEqual([
      { id: 'c-a', nombre: 'Día', tipo: 'fecha', avisar: true },
      { id: 'c-b', nombre: 'Asiento', tipo: 'opciones', opciones: ['Ventana', 'Pasillo'] },
      { id: '_precio', nombre: 'Precio', tipo: 'rango' },
    ]);
    expect(l).toMatchObject({ conHecho: false, orden: 'fecha' });
    expect(tiposParaAnadir(l)).not.toContain('rango');
    expect(tiposParaAnadir(l)).toContain('ciudad');
    expect(nuevoCampo('ciudad').id).toBe('_ciudad');
  });

  it('lee los valores sin fiarse', () => {
    expect(leerValores('{"c-a":"2027-01-14","c-b":3,"c-c":true,"c-d":{"importe":7900,"moneda":"JPY"},"c-e":{"x":1},"otro":"x","c-f":null}')).toEqual({
      'c-a': '2027-01-14',
      'c-b': 3,
      'c-c': true,
      'c-d': { importe: 7900, moneda: 'JPY' },
    });
    expect(leerValores('no es json')).toEqual({});
    expect(leerValores(null)).toEqual({});
  });

  const entradas: Lista = {
    id: 'l',
    nombre: 'Entradas',
    icono: 'entradas',
    color: '#000000',
    conHecho: true,
    orden: 'fecha',
    campos: [
      { id: 'c-dia', nombre: 'Día', tipo: 'fecha', avisar: true },
      { id: 'c-hora', nombre: 'Hora', tipo: 'hora' },
      { id: 'c-pre', nombre: 'Precio', tipo: 'precio' },
      { id: 'c-loc', nombre: 'Localizador', tipo: 'texto' },
      { id: 'c-notas', nombre: 'Detalles', tipo: 'textoLargo' },
      { id: 'c-qr', nombre: 'QR', tipo: 'archivo' },
    ],
  };
  const disney = el('Disneyland', { 'c-dia': '2027-01-14', 'c-hora': '08:00', 'c-pre': { importe: 9400, moneda: 'JPY' }, 'c-loc': 'ABC123', 'c-notas': 'largo', 'c-qr': 'qr.jpg' });
  const nintendo = el('Nintendo Museum', { 'c-dia': '2027-01-27', 'c-hora': '16:00', 'c-pre': { importe: 3300, moneda: 'JPY' } });
  const sinDia = el('Ghibli', {});

  it('resumen de la fila, fecha, archivos y orden por fecha', () => {
    expect(resumenElemento(disney, entradas, 'JPY')).toMatch(/^14 ene\.? · 08:00 · ¥/);
    expect(resumenElemento(disney, entradas, 'JPY', ['c-dia'])).toMatch(/^08:00 · ¥.* · ABC123$/);
    expect(fechaDe(disney, entradas)).toEqual({ fecha: '2027-01-14', hora: '08:00' });
    expect(fechaDe(sinDia, entradas)).toBeUndefined();
    expect(archivosDe(disney, entradas)).toEqual(['qr.jpg']);
    expect(ordenarElementos([sinDia, nintendo, { ...disney, hecho: true }, disney], entradas).map((e) => `${e.nombre}${e.hecho ? '✓' : ''}`)).toEqual([
      'Disneyland',
      'Nintendo Museum',
      'Ghibli',
      'Disneyland✓',
    ]);
  });

  it('precio: suma lo pendiente con el campo de precio y propone el gasto', () => {
    expect(resumirLista([disney, nintendo, { ...disney, hecho: true }], 'JPY', entradas).pendientePorMoneda).toEqual({ JPY: [12700, 12700] });
    expect(precioPropuesto(disney, entradas, 'JPY')).toEqual({ importe: 9400, moneda: 'JPY' });
    expect(precioPropuesto(sinDia, entradas, 'JPY')).toBeUndefined();
  });

  it('aviso: con hora, instante en la zona del viaje; sin hora, el día; lo hecho no avisa', () => {
    expect(avisoDe(disney, entradas, 'Asia/Tokyo')).toEqual({ aviso: '2027-01-13T23:00:00.000Z', avisoDiario: 1 });
    expect(avisoDe({ ...disney, valores: { 'c-dia': '2027-01-14' } }, entradas, 'Asia/Tokyo')).toEqual({ aviso: '2027-01-14', avisoDiario: 1 });
    expect(avisoDe({ ...disney, hecho: true }, entradas, 'Asia/Tokyo').aviso).toBeNull();
    const sinAvisar = { ...entradas, campos: entradas.campos.map((c) => ({ ...c, avisar: false })) };
    expect(avisoDe(disney, sinAvisar, 'Asia/Tokyo').aviso).toBeNull();
    expect(avisoDe(disney, { ...entradas, conHecho: false }, 'Asia/Tokyo').avisoDiario).toBe(0);
  });
});
