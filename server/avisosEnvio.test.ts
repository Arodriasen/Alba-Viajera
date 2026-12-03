import { D1DePrueba } from './d1-de-prueba';
import { borrarSuscripcion, guardarSuscripcion, mandarAvisos, PeticionSuscripcion, suscripcionPorEndpoint, type ContenidoAviso, type Enviar } from './avisosEnvio';
import type { ResultadoPush } from './webPush';

const peticion = (endpoint: string, extra: object = {}) =>
  PeticionSuscripcion.parse({ suscripcion: { endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }, zona: 'Europe/Madrid', ...extra });

async function conReservas() {
  const db = await D1DePrueba.crear();
  db.db.exec(`DELETE FROM reservas; INSERT INTO reservas (id, titulo, venta, estado, recordar, actualizado, borrado, version) VALUES
    ('res-jr', 'JR Pass', '2026-12-09T11:00:00.000Z', 'pendiente', NULL, 1, 0, 1),
    ('res-hecha', 'Disney', '2026-12-09T11:00:00.000Z', 'comprada', NULL, 1, 0, 1),
    ('res-borrada', 'Otra', '2026-12-09T11:00:00.000Z', 'pendiente', NULL, 1, 1, 1),
    ('v1abc:res-x', 'USJ', '2026-12-09T11:00:00.000Z', 'pendiente', 0, 1, 0, 1)`);
  return db;
}

function registro(respuesta: ResultadoPush = 'enviado') {
  const mandados: { endpoint: string; c: ContenidoAviso }[] = [];
  const enviar: Enviar = async (d, c) => {
    mandados.push({ endpoint: d.endpoint, c });
    return respuesta;
  };
  return { mandados, enviar };
}

describe('mandarAvisos', () => {
  it('manda a cada móvil lo pendiente con venta, una sola vez', async () => {
    const db = await conReservas();
    await guardarSuscripcion(db, peticion('https://push.example/1'));
    const { mandados, enviar } = registro();
    // Día después de la venta, 10:00 en Madrid: diario del JR Pass; USJ tiene apagado el diario.
    const ahora = new Date('2026-12-10T09:00:00Z');
    expect(await mandarAvisos(db, enviar, ahora)).toEqual({ enviados: 1, caducadas: 0, errores: 0 });
    expect(mandados.map((m) => [m.c.titulo, m.c.url, m.c.etiqueta])).toEqual([['JR Pass', '/reserva/res-jr?viaje=japon', 'res-jr']]);
    expect(await mandarAvisos(db, enviar, new Date('2026-12-10T12:00:00Z'))).toEqual({ enviados: 0, caducadas: 0, errores: 0 });
  });

  it('el aviso de 3 días llega también a las reservas de otros viajes', async () => {
    const db = await conReservas();
    await guardarSuscripcion(db, peticion('https://push.example/1'));
    const { mandados, enviar } = registro();
    await mandarAvisos(db, enviar, new Date('2026-12-06T09:00:00Z'));
    expect(mandados.map((m) => m.c.url).sort()).toEqual(['/reserva/res-jr?viaje=japon', '/reserva/res-x?viaje=v1abc']);
  });

  it('olvida los móviles que ya no quieren avisos y reintenta los errores', async () => {
    const db = await conReservas();
    await guardarSuscripcion(db, peticion('https://push.example/1'));
    expect(await mandarAvisos(db, registro('caducada').enviar, new Date('2026-12-10T09:00:00Z'))).toEqual({ enviados: 0, caducadas: 1, errores: 0 });
    expect(await suscripcionPorEndpoint(db, 'https://push.example/1')).toBeUndefined();

    await guardarSuscripcion(db, peticion('https://push.example/2'));
    expect((await mandarAvisos(db, registro('error').enviar, new Date('2026-12-10T09:00:00Z'))).errores).toBe(1);
    expect((await mandarAvisos(db, registro().enviar, new Date('2026-12-10T09:05:00Z'))).enviados).toBe(1);
  });

  it('guardar otra vez actualiza la zona, la hora y el idioma; borrar la quita', async () => {
    const db = await D1DePrueba.crear();
    await guardarSuscripcion(db, peticion('https://push.example/1'));
    await guardarSuscripcion(db, peticion('https://push.example/1', { zona: 'Asia/Tokyo', hora: '08:30', idioma: 'en', diarios: false }));
    expect(await suscripcionPorEndpoint(db, 'https://push.example/1')).toMatchObject({ zona: 'Asia/Tokyo', hora: '08:30', idioma: 'en', diarios: false });
    await borrarSuscripcion(db, 'https://push.example/1');
    expect(await suscripcionPorEndpoint(db, 'https://push.example/1')).toBeUndefined();
  });

  it('rechaza zonas u horas raras', () => {
    expect(() => peticion('https://push.example/1', { zona: 'Marte/Olympus' })).toThrow();
    expect(() => peticion('https://push.example/1', { hora: '25:00' })).toThrow();
    expect(() => peticion('http://push.example/1')).toThrow();
  });
});
