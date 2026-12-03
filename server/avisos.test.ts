import { avisosQueTocan, diasHasta, enZona, urlDe, urlDeReserva, type ObjetivoAviso, type Suscripcion } from './avisos';

const madrid: Suscripcion = { id: 's1', endpoint: 'https://push.example/1', p256dh: 'x', auth: 'y', zona: 'Europe/Madrid', hora: '10:00', idioma: 'es', diarios: true };
// JR Pass: sale a la venta el 9 dic 2026 a las 12:00 de Madrid (11:00 UTC).
const jr: ObjetivoAviso = { id: 'res-jr', clase: 'reserva', titulo: 'JR Pass', instante: new Date('2026-12-09T11:00:00Z'), recordar: true, hasta: '2027-01-22' };
/** Instante de Madrid en invierno (UTC+1). */
const madridA = (fecha: string, hora: string) => new Date(new Date(`${fecha}T${hora}:00Z`).getTime() - 3_600_000);
const tipos = (ahora: Date, s = madrid, r = jr, enviados = new Set<string>()) => avisosQueTocan(s, [r], ahora, enviados).map((a) => a.tipo);

describe('avisosQueTocan', () => {
  it('3 días antes, 1 día antes y el mismo día, a partir de la hora de avisos', () => {
    expect(tipos(madridA('2026-12-06', '09:59'))).toEqual([]);
    expect(tipos(madridA('2026-12-06', '10:00'))).toEqual(['v3']);
    expect(tipos(madridA('2026-12-07', '15:00'))).toEqual([]);
    expect(tipos(madridA('2026-12-08', '22:00'))).toEqual(['v1']);
    expect(tipos(madridA('2026-12-09', '10:05'))).toEqual(['v0']);
  });

  it('15 minutos antes de la venta, sin repetir el del mismo día', () => {
    expect(tipos(madridA('2026-12-09', '11:44'))).toEqual(['v0']);
    expect(tipos(madridA('2026-12-09', '11:45'))).toEqual(['v15']);
    expect(tipos(madridA('2026-12-09', '12:00'))).toEqual([]);
    // Venta a las 10:10: a las 10:00 solo el de 15 minutos.
    const pronto = { ...jr, instante: new Date('2026-12-09T09:10:00Z') };
    expect(tipos(madridA('2026-12-09', '10:00'), madrid, pronto)).toEqual(['v15']);
    // Venta antes de la hora de avisos: no hay aviso del mismo día (vale el de 15 minutos).
    const madrugada = { ...jr, instante: new Date('2026-12-09T06:00:00Z') };
    expect(tipos(madridA('2026-12-09', '06:50'), madrid, madrugada)).toEqual(['v15']);
    expect(tipos(madridA('2026-12-09', '10:00'), madrid, madrugada)).toEqual([]);
  });

  it('cada día después de la venta, hasta el día en que se usa; se puede apagar en la reserva o en el móvil', () => {
    expect(tipos(madridA('2026-12-10', '10:00'))).toEqual(['diario']);
    expect(tipos(madridA('2027-01-22', '10:00'))).toEqual(['diario']);
    expect(tipos(madridA('2027-01-23', '10:00'))).toEqual([]);
    expect(tipos(madridA('2026-12-10', '10:00'), madrid, { ...jr, recordar: false })).toEqual([]);
    expect(tipos(madridA('2026-12-10', '10:00'), { ...madrid, diarios: false })).toEqual([]);
  });

  it('no repite lo ya enviado; el diario lleva la fecha y cambiar la venta empieza de nuevo', () => {
    const [a] = avisosQueTocan(madrid, [jr], madridA('2026-12-10', '10:00'), new Set());
    expect(a.clave).toBe('s1|res-jr|2026-12-09T11:00:00.000Z|d2026-12-10');
    expect(tipos(madridA('2026-12-10', '18:00'), madrid, jr, new Set([a.clave]))).toEqual([]);
    expect(tipos(madridA('2026-12-11', '10:00'), madrid, jr, new Set([a.clave]))).toEqual(['diario']);
    const v3 = 's1|res-jr|2026-12-09T11:00:00.000Z|v3';
    expect(tipos(madridA('2026-12-06', '10:00'), madrid, jr, new Set([v3]))).toEqual([]);
    const otraVenta = { ...jr, instante: new Date('2026-12-09T13:00:00Z') };
    expect(tipos(madridA('2026-12-06', '10:00'), madrid, otraVenta, new Set([v3]))).toEqual(['v3']);
  });

  it('usa la hora y el idioma del móvil (en Japón, la de Japón)', () => {
    const tokio: Suscripcion = { ...madrid, zona: 'Asia/Tokyo', idioma: 'en' };
    // 11:00 UTC = 20:00 en Tokio del 9: el de 3 días es el 6 a las 10:00 de Tokio (01:00 UTC).
    expect(tipos(new Date('2026-12-06T00:59:00Z'), tokio)).toEqual([]);
    const [a] = avisosQueTocan(tokio, [jr], new Date('2026-12-06T01:00:00Z'), new Set());
    expect(a.tipo).toBe('v3');
    expect(a.cuerpo).toMatch(/^Goes on sale in 3 days: .*20:00/);
    const [b] = avisosQueTocan(madrid, [jr], madridA('2026-12-08', '10:00'), new Set());
    expect(b.cuerpo).toBe('Sale a la venta mañana a las 12:00.');
    expect(b.titulo).toBe('JR Pass');
  });
});

describe('utilidades', () => {
  it('enZona, diasHasta y urlDeReserva', () => {
    expect(enZona(new Date('2026-12-31T23:30:00Z'), 'Asia/Tokyo')).toEqual({ fecha: '2027-01-01', hora: '08:30' });
    expect(diasHasta('2026-12-30', '2027-01-02')).toBe(3);
    expect(diasHasta('2026-12-10', '2026-12-09')).toBe(-1);
    expect(urlDeReserva('res-jr')).toBe('/reserva/res-jr?viaje=japon');
    expect(urlDeReserva('v1abc:xyz')).toBe('/reserva/xyz?viaje=v1abc');
    expect(urlDe('v1abc:c1', 'elemento')).toBe('/elemento/c1?viaje=v1abc');
  });
});

describe('avisos de los apartados', () => {
  const visa: ObjetivoAviso = { id: 'v1abc:e1', clase: 'elemento', titulo: 'Rellenar Visit Japan Web', dia: '2027-01-09', recordar: true };
  const tiposDe = (o: ObjetivoAviso, ahora: Date, s = madrid) => avisosQueTocan(s, [o], ahora, new Set()).map((a) => [a.tipo, a.cuerpo]);

  it('sin hora: 3 días, 1 día y el mismo día a la hora de avisos; luego cada día si se recuerda', () => {
    expect(tiposDe(visa, madridA('2027-01-06', '10:00'))).toEqual([['v3', 'Es en 3 días: sáb, 9 ene.']]);
    expect(tiposDe(visa, madridA('2027-01-08', '10:00'))).toEqual([['v1', 'Es mañana.']]);
    expect(tiposDe(visa, madridA('2027-01-09', '09:00'))).toEqual([]);
    expect(tiposDe(visa, madridA('2027-01-09', '10:00'))).toEqual([['v0', 'Es hoy.']]);
    expect(tiposDe(visa, madridA('2027-01-10', '10:00'))).toEqual([['diario', 'Sigue sin hacer (era el 9 ene). Márcalo como hecho y dejará de avisar.']]);
    expect(tiposDe({ ...visa, recordar: false }, madridA('2027-01-10', '10:00'))).toEqual([]);
    const [a] = avisosQueTocan(madrid, [visa], madridA('2027-01-09', '10:00'), new Set());
    expect(a.url).toBe('/elemento/e1?viaje=v1abc');
    expect(a.clave).toBe('s1|v1abc:e1|2027-01-09|v0');
  });

  it('con hora: como las reservas, también 15 minutos antes', () => {
    const disney: ObjetivoAviso = { id: 'e2', clase: 'elemento', titulo: 'Disneyland', instante: new Date('2027-01-14T11:00:00Z'), recordar: false };
    expect(tiposDe(disney, madridA('2027-01-13', '10:00'))).toEqual([['v1', 'Es mañana a las 12:00.']]);
    expect(tiposDe(disney, madridA('2027-01-14', '10:00'))).toEqual([['v0', 'Es hoy a las 12:00.']]);
    expect(tiposDe(disney, madridA('2027-01-14', '11:50'))).toEqual([['v15', 'Es en 15 minutos (12:00).']]);
    expect(tiposDe(disney, madridA('2027-01-15', '10:00'))).toEqual([]);
  });
});
