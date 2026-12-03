import { PLANTILLA_JAPON_2027 } from '@/domain/plantillas';
import type { Alojamiento } from '@/domain/viaje';

import { avisosDeAlertas, deNocheEnJapon, lugaresDeHoy, meteoParaAvisar, terremotosParaAvisar, tsunamiParaAvisar } from './alertas';
import type { Suscripcion } from './avisos';
import { D1DePrueba } from './d1-de-prueba';
import { guardarSuscripcion, mandarAlertas, PeticionSuscripcion, type Enviar } from './avisosEnvio';

const config = PLANTILLA_JAPON_2027;
const hotel = (id: string, ciudad: string, entrada: string, salida: string): Alojamiento => ({ id, nombre: id, ciudad, entrada, salida, estado: 'reservado' });
const hoteles = [hotel('tavinos', 'Tokio', '2027-01-12', '2027-01-17'), hotel('tokanso', 'Nikko', '2027-01-17', '2027-01-18'), hotel('tavinos2', 'Tokio', '2027-01-18', '2027-01-22')];

/** Un instante a una hora de Japón (UTC+9). */
const enJapon = (fecha: string, hora: string) => new Date(`${fecha}T${hora}:00+09:00`);
const terremoto = (fechaHora: string, puntos: [string, number][]) => ({
  code: 551,
  earthquake: { time: fechaHora, maxScale: Math.max(...puntos.map((p) => p[1])) },
  points: puntos.map(([pref, scale]) => ({ pref, scale })),
});

describe('dónde estáis hoy', () => {
  it('ciudad del día o del hotel; el día de cambio, las dos', () => {
    expect(lugaresDeHoy(config, '2027-01-14', undefined, hoteles)).toEqual({ prefs: ['東京都'], lugares: [{ ciudad: 'Tokio', pref: '東京都', oficina: '130000', zona: '130010' }] });
    // El 17 se va a Nikko: Nikko (esta noche) y Tokio (anoche).
    expect(lugaresDeHoy(config, '2027-01-17', undefined, hoteles)?.prefs.sort()).toEqual(['東京都', '栃木県'].sort());
    // El día escrito manda.
    expect(lugaresDeHoy(config, '2027-01-14', 'Nikko', hoteles)?.prefs).toContain('栃木県');
  });

  it('solo durante el viaje y solo en Japón', () => {
    expect(lugaresDeHoy(config, '2026-12-20', undefined, hoteles)).toBeUndefined();
    expect(lugaresDeHoy(config, '2027-02-05', undefined, hoteles)).toBeUndefined();
    expect(lugaresDeHoy({ ...config, pais: 'IT' }, '2027-01-14', undefined, hoteles)).toBeUndefined();
  });
});

describe('terremotos', () => {
  const ahora = enJapon('2027-01-14', '15:10');
  it('intensidad 3 de día en vuestra prefectura; no en otras', () => {
    const r = terremotosParaAvisar([terremoto('2027/01/14 15:02:00', [['東京都', 30], ['千葉県', 40]])], ['東京都'], ahora);
    expect(r).toMatchObject([{ tipo: 'terremoto', escala: 30, pref: '東京都', clave: 'eq2027/01/14 15:02:00' }]);
    expect(terremotosParaAvisar([terremoto('2027/01/14 15:02:00', [['千葉県', 50]])], ['東京都'], ahora)).toEqual([]);
    expect(terremotosParaAvisar([terremoto('2027/01/14 15:02:00', [['東京都', 20]])], ['東京都'], ahora)).toEqual([]);
  });

  it('de noche (22:00–7:00) solo desde intensidad 4', () => {
    const noche = enJapon('2027-01-15', '03:05');
    expect(deNocheEnJapon(noche)).toBe(true);
    expect(deNocheEnJapon(enJapon('2027-01-15', '07:00'))).toBe(false);
    expect(terremotosParaAvisar([terremoto('2027/01/15 03:00:00', [['東京都', 30]])], ['東京都'], noche)).toEqual([]);
    expect(terremotosParaAvisar([terremoto('2027/01/15 03:00:00', [['東京都', 40]])], ['東京都'], noche)).toHaveLength(1);
  });

  it('un terremoto repetido (primer aviso y detalle) sale una vez, con la mayor intensidad; los viejos, no', () => {
    const r = terremotosParaAvisar([terremoto('2027/01/14 15:02:00', [['東京都', 30]]), terremoto('2027/01/14 15:02:00', [['東京都', 40]])], ['東京都'], ahora);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ escala: 40 });
    expect(terremotosParaAvisar([terremoto('2027/01/14 14:00:00', [['東京都', 50]])], ['東京都'], ahora)).toEqual([]);
    expect(terremotosParaAvisar('no es una lista', ['東京都'], ahora)).toEqual([]);
  });
});

describe('tsunamis', () => {
  const ahora = enJapon('2027-01-14', '15:10');
  const boletin = (areas: [string, string][], cancelado = false) => [
    { code: 552, cancelled: cancelado, issue: { time: '2027/01/14 15:05:00' }, areas: areas.map(([name, grade]) => ({ name, grade })) },
  ];
  it('si toca vuestra costa, con el peor nivel', () => {
    const r = tsunamiParaAvisar(boletin([['東京湾内湾', 'Watch'], ['千葉県九十九里・外房', 'Warning']]), ['東京都'], ahora);
    expect(r).toMatchObject([{ tipo: 'tsunami', nivel: 'vigilancia', zonas: ['東京湾内湾'] }]);
    expect(tsunamiParaAvisar(boletin([['大阪府', 'MajorWarning']]), ['大阪府'], ahora)).toMatchObject([{ nivel: 'aviso-grave' }]);
  });
  it('nada si es en otra costa, si está cancelado o si la prefectura no tiene costa', () => {
    expect(tsunamiParaAvisar(boletin([['北海道太平洋沿岸東部', 'Warning']]), ['東京都'], ahora)).toEqual([]);
    expect(tsunamiParaAvisar(boletin([['東京湾内湾', 'Warning']], true), ['東京都'], ahora)).toEqual([]);
    expect(tsunamiParaAvisar(boletin([['東京湾内湾', 'Warning']]), ['栃木県'], ahora)).toEqual([]);
  });
});

describe('alertas de la JMA', () => {
  const jma = (zona: string, warnings: [string, string][]) => ({ areaTypes: [{ areas: [{ code: zona, warnings: warnings.map(([code, status]) => ({ code, status })) }, { code: '999999', warnings: [{ code: '06', status: '発表' }] }] }] });
  it('solo las serias (警報, 特別警報) de vuestra zona, una vez al día', () => {
    const nikko = { zona: '090020', oficina: '090000', ciudad: 'Nikko' };
    const r = meteoParaAvisar(jma('090020', [['06', '発表'], ['12', '発表'], ['36', '継続'], ['04', '解除']]), nikko, '2027-01-17');
    expect(r.map((x) => x.tipo === 'meteo' && [x.nombre, x.emergencia])).toEqual([
      ['Nevada intensa', true],
      ['Nevada intensa', false],
    ]);
    expect(r[0].clave).toBe('m090020|36|2027-01-17');
    // La zona exacta no viene en el fichero: las de toda la prefectura (04 = inundaciones y 06, también serias).
    expect(meteoParaAvisar(jma('130010', [['04', '発表']]), nikko, '2027-01-17').map((x) => x.clave)).toEqual(['m090000|04|2027-01-17', 'm090000|06|2027-01-17']);
  });

  it('sin zona exacta (ciudad nueva), las de toda la prefectura', () => {
    const hakone = { oficina: '140000', ciudad: 'Hakone' };
    const r = meteoParaAvisar(jma('140020', [['36', '発表']]), hakone, '2027-01-20');
    expect(r.map((x) => x.clave)).toEqual(['m140000|36|2027-01-20', 'm140000|06|2027-01-20']);
  });
});

describe('textos de los avisos', () => {
  const s: Suscripcion = { id: 's1', endpoint: 'https://push.example/1', p256dh: 'x', auth: 'y', zona: 'Asia/Tokyo', hora: '10:00', idioma: 'es', diarios: true };
  const eq = { tipo: 'terremoto' as const, clave: 'eq1', hora: enJapon('2027-01-14', '23:12'), escala: 40, pref: '東京都' };
  it('en español y en inglés, a la hora del móvil, y abre Avisos', () => {
    const [a] = avisosDeAlertas(s, [eq], new Set());
    expect(a).toMatchObject({ titulo: 'Terremoto: intensidad 4 en Tokio', url: '/avisos', clave: 's1|eq1' });
    expect(a.cuerpo).toMatch(/^A las 23:12\. Agachaos/);
    const [b] = avisosDeAlertas({ ...s, idioma: 'en' }, [eq, { tipo: 'meteo', clave: 'm1', nombre: 'Nevada intensa', emergencia: false, ciudad: 'Kioto' }], new Set());
    expect(b.titulo).toBe('Earthquake: intensity 4 in Tokyo');
    const [, c] = avisosDeAlertas({ ...s, idioma: 'en' }, [eq, { tipo: 'meteo', clave: 'm1', nombre: 'Nevada intensa', emergencia: false, ciudad: 'Kioto' }], new Set());
    expect(c.titulo).toBe('Heavy snow in Kyoto');
    expect(avisosDeAlertas(s, [eq], new Set(['s1|eq1']))).toEqual([]);
  });
});

describe('mandarAlertas (con la base de datos)', () => {
  const peticion = (endpoint: string, alertas = true) =>
    PeticionSuscripcion.parse({ suscripcion: { endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }, zona: 'Asia/Tokyo', alertas });
  const fuentes = (quakes: unknown) => async (url: string) => (url.includes('codes=551') ? quakes : url.includes('codes=552') ? [] : { areaTypes: [{ areas: [] }] });

  it('avisa a los móviles que las quieren, una sola vez, solo durante el viaje', async () => {
    const db = await D1DePrueba.crear();
    await guardarSuscripcion(db, peticion('https://push.example/1'));
    await guardarSuscripcion(db, peticion('https://push.example/2', false));
    const mandados: string[] = [];
    const enviar: Enviar = async (d, c) => {
      mandados.push(`${d.endpoint} ${c.titulo}`);
      return 'enviado';
    };
    // El 14 de enero estáis en Tokio (hoteles de la migración 0002).
    const ahora = enJapon('2027-01-14', '15:10');
    const quakes = [terremoto('2027/01/14 15:02:00', [['東京都', 30]])];
    expect(await mandarAlertas(db, enviar, fuentes(quakes), ahora)).toMatchObject({ enviados: 1, eventos: 1 });
    expect(mandados).toEqual(['https://push.example/1 Terremoto: intensidad 3 en Tokio']);
    expect(await mandarAlertas(db, enviar, fuentes(quakes), enJapon('2027-01-14', '15:11'))).toMatchObject({ enviados: 0 });
    // Antes del viaje, nada (ni se consulta).
    let consultas = 0;
    await mandarAlertas(db, enviar, async (u) => (consultas++, fuentes(quakes)(u)), enJapon('2026-12-20', '12:00'));
    expect(consultas).toBe(0);
  });
});
