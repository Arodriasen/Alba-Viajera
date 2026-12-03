import { useEffect, useState } from 'react';

import { diarioEnHoy } from '@/domain/diario';
import { TarjetaDiario } from '../componentes/Diario';

import { horaEn } from '@/domain/clima';
import { tiene } from '@/domain/config';
import { tituloDelViaje } from '@/domain/viajes';
import { Link } from 'react-router-dom';

import {
  alojamientoDeLaNoche,
  ciudadDelDia,
  delDia,
  diaJrPass,
  enlaceGoogleMaps,
  fase,
  fechaCorta,
  fechaLarga,
  instanteDe,
  ordenarReservas,
  porComprar,
  proximoConHora,
  salida,
  sumarDias,
  trayectosDelDia,
  type Fecha,
} from '@/domain/viaje';

import { useAlba, useConsulta } from '../AlbaViajera';
import { BotonAnadir, Cabecera, Cargando, FilaReserva, Portada, TarjetaAlojamiento, TarjetaTrayecto } from '../componentes/comunes';
import { ElementosDelDia } from './ListasPage';
import { ChipTiempo, ConsejoTiempo, FranjaAvisos } from '../componentes/clima';
import { EnlaceParque } from '../componentes/EnlaceParque';
import { FotoDelDia } from '../componentes/FotoDelDia';
import { Icono } from '../componentes/Icono';
import { PortadaDia } from '../componentes/PortadaDia';
import { CuentaAtras, RelojDestino, Restante, useMinuto } from '../componentes/tiempo';
import { TarjetaGastosHoy } from './GastosPage';
import { TarjetaTaxFree } from './TaxFreePage';
import { ResumenViaje } from './ResumenViaje';
import { TarjetaVuelo } from '../componentes/TarjetaVuelo';
import { TarjetaConsejos } from '../componentes/TarjetaConsejos';
import { cambioDeHotel, diasSuica, facturacionAbierta, ultimoTrenPendiente } from '@/domain/consejos';
import { t } from '@/domain/i18n';

export function HoyPage() {
  const { hoy, simulando, config } = useAlba();
  const f = fase(hoy, config);
  return (
    <>
      <Cabecera titulo={tituloDelViaje(config.destino, config.nombre)} atras="/" iconoAtras="viajes" textoAtras={t('Todos los viajes')}>
        <Link to="/ajustes" className="accion" aria-label={t('Ajustes del viaje')}>
          <Icono nombre="ajustes" />
        </Link>
      </Cabecera>
      <main className="contenido">
        {simulando && (
          <div className="aviso ai">
            {t('Viendo el {fecha}', { fecha: fechaLarga(hoy) })}
            <a href="/hoy?hoy=">{t('Volver a hoy')}</a>
          </div>
        )}
        {f.tipo === 'antes' && <Antes />}
        {f.tipo === 'durante' && <Durante fecha={hoy} dia={f.dia} total={f.total} />}
        {f.tipo === 'despues' && <ResumenViaje />}
      </main>
    </>
  );
}

function Antes() {
  const { config, hoy, simulando } = useAlba();
  const ahoraReal = useMinuto();
  // Con ?hoy= simulado, "ahora" es esa fecha a la misma hora de casa.
  const ahora = simulando ? instanteDe(hoy, horaEn(ahoraReal, config.zonaOrigen), config) : ahoraReal;
  const datos = useConsulta(async ({ viaje }) => ({ reservas: await viaje.reservas(), alojamientos: await viaje.alojamientos() }), []);
  if (!datos) return <Cargando />;
  const compras = porComprar(datos.reservas);
  const conVenta = compras.filter((r) => r.venta);
  const sinVenta = compras.filter((r) => !r.venta);
  const porDecidir = datos.alojamientos.filter((a) => a.estado === 'pendiente' || a.estado === 'cancelar');

  return (
    <>
      <Portada ciudad={{ nombre: config.destino, kanji: config.simbolo, color: config.color }}>
        <p className="etiqueta">
          {config.destino} · {config.simbolo} · faltan
        </p>
        <CuentaAtras hasta={salida(config)} />
        <p className="sub">{t('Vuelo el {inicio} a las {horaSalida} (hora de {ciudad})', { inicio: fechaCorta(config.inicio), horaSalida: config.horaSalida, ciudad: config.salida.ciudad })}</p>
        <p className="sub muy-pequeno">
          <RelojDestino />
        </p>
        {tiene(config, 'tiempo') && <ChipTiempo ciudad={config.ciudades[0]?.nombre} texto={`${config.ciudades[0]?.nombre ?? config.destino} ahora:`} />}
      </Portada>

      {facturacionAbierta('ida', ahora, config) && <TarjetaVuelo tramo="ida" facturacion />}

      {tiene(config, 'reservas') && conVenta.length > 0 && (
        <section className="seccion">
          <div className="seccion-cabecera">
            <p className="etiqueta">{t('Salen a la venta')}</p>
            <Link to="/reservas">{t('Todas')}</Link>
          </div>
          <div className="lista">
            {conVenta.map((r) => (
              <FilaReserva key={r.id} reserva={r} />
            ))}
          </div>
          <p className="muy-pequeno secundario" style={{ margin: 0 }}>{t('Horas de este móvil.')}</p>
        </section>
      )}

      {tiene(config, 'reservas') && sinVenta.length > 0 && (
        <section className="seccion">
          <p className="etiqueta">{t('También pendiente')}</p>
          <div className="lista">
            {sinVenta.map((r) => (
              <FilaReserva key={r.id} reserva={r} />
            ))}
          </div>
        </section>
      )}
      {tiene(config, 'reservas') && <BotonAnadir to="/reserva/nueva" texto={t('Añadir reserva o entrada')} />}

      {porDecidir.length > 0 && (
        <section className="seccion">
          <p className="etiqueta">{t('Alojamientos por decidir')}</p>
          <div className="lista">
            {porDecidir.map((a) => (
              <Link key={a.id} to={`/alojamiento/${a.id}`} className="fila">
                <span className="texto">
                  <span className="negrita recorte">{a.nombre}</span>
                  <span className="pequeno secundario">{a.ciudad}</span>
                </span>
                <span className={`pastilla ${a.estado === 'cancelar' ? 'shu' : 'ocre'}`}>{a.estado === 'cancelar' ? t('cancelar') : t('por decidir')}</span>
                <Icono nombre="chevron" tamano={18} />
              </Link>
            ))}
          </div>
        </section>
      )}

      <a className="boton claro" href={`/hoy?hoy=${sumarDias(config.inicio, 3)}`}>
        <Icono nombre="sol" tamano={18} />{t('Ver cómo será un día del viaje')}</a>
    </>
  );
}

function Durante({ fecha, dia, total }: { fecha: Fecha; dia: number; total: number }) {
  const { simulando, config } = useAlba();
  useMinuto(); // el último tren y la facturación cambian con la hora
  const [destino, setDestino] = useState('');
  const manana = sumarDias(fecha, 1);
  const datos = useConsulta(
    async ({ viaje }) => ({
      dia: await viaje.dia(fecha),
      ayer: await viaje.dia(sumarDias(fecha, -1)),
      manana: await viaje.dia(manana),
      reservas: await viaje.reservas(),
      alojamientos: await viaje.alojamientos(),
      trayectos: await viaje.trayectos(),
    }),
    [fecha],
  );
  // El diario de ayer sale por la mañana solo si estaba sin escribir al abrir Hoy (así no desaparece
  // mientras se escribe).
  const diarioAyer = useConsulta(async ({ viaje }) => ({ vacio: !(await viaje.diario(sumarDias(fecha, -1))) }), [fecha]);
  const [ayerVacio, setAyerVacio] = useState<boolean>();
  useEffect(() => {
    if (diarioAyer && ayerVacio === undefined) setAyerVacio(diarioAyer.vacio);
  }, [diarioAyer, ayerVacio]);
  if (!datos) return <Cargando />;

  const jr = tiene(config, 'jrpass') ? diaJrPass(fecha, config) : undefined;
  const reservas = ordenarReservas(delDia(datos.reservas, fecha)).filter((r) => r.estado !== 'descartada');
  const trayectos = trayectosDelDia(datos.trayectos, fecha);
  const noche = alojamientoDeLaNoche(datos.alojamientos, fecha);
  const ciudadHoy = ciudadDelDia(fecha, datos.dia, datos.alojamientos);
  // Con ?hoy= simulado, "ahora" es esa fecha a la misma hora (para ver la tarjeta de "lo siguiente").
  const ahoraReal = new Date();
  const ahora = simulando ? instanteDe(fecha, horaEn(ahoraReal, config.zona), config) : ahoraReal;
  const proximo = proximoConHora(datos.reservas, datos.trayectos, ahora, config);
  const ultimoTren = ultimoTrenPendiente([datos.ayer, datos.dia], ahora, config);
  const cambioHoy = cambioDeHotel(datos.alojamientos, fecha);
  const cambioManana = cambioDeHotel(datos.alojamientos, manana);
  const diario = diarioEnHoy(fecha, horaEn(ahora, config.zona), config);
  const verDiario = diario && (!diario.ayer || ayerVacio === true);

  return (
    <>
      <PortadaDia dia={datos.dia} fecha={fecha} ciudad={ciudadHoy}>
        <p className="etiqueta">{t('Día {dia} de {total} · {fecha}', { dia, total, fecha: fechaLarga(fecha) })}</p>
        <p className="titulo-dia">{datos.dia?.titulo || t('Día libre')}</p>
        <div className="pastillas">
          {ciudadHoy && <span className="pastilla blanca">{ciudadHoy}</span>}
          {jr && (
            <span className="pastilla">{t('JR Pass · día {jr} de {dias}', { jr, dias: config.modulos.japon.jrPass.dias })}</span>
          )}
        </div>
        <p className="sub muy-pequeno">
          <RelojDestino texto={t('Hora de {destino}:', { destino: config.destino })} />
        </p>
        {tiene(config, 'tiempo') && <ChipTiempo ciudad={ciudadHoy} />}
      </PortadaDia>

      {tiene(config, 'avisos') && <FranjaAvisos ciudad={ciudadHoy} />}
      {fecha === config.inicio && <TarjetaVuelo tramo="ida" facturacion={facturacionAbierta('ida', ahora, config)} />}
      {(fecha === config.vueltaFecha || facturacionAbierta('vuelta', ahora, config)) && <TarjetaVuelo tramo="vuelta" facturacion={facturacionAbierta('vuelta', ahora, config)} />}

      {ultimoTren && (
        <div className={`tarjeta proximo ${ultimoTren.urgente ? 'urgente' : 'tranquilo'}`}>
          <Icono nombre="tren" tamano={22} />
          <span className="texto">
            <span className="etiqueta">{t('Último tren al hotel · {hora}', { hora: ultimoTren.hora })}</span>
            <span className="negrita">{ultimoTren.urgente ? t('¡Queda menos de una hora!') : t('Para no quedaros sin tren')}</span>
          </span>
          <span className="cuando">
            en <Restante hasta={ultimoTren.cuando} desfase={ahora.getTime() - ahoraReal.getTime()} />
          </span>
        </div>
      )}

      {cambioManana && (
        <TarjetaConsejos tipo="cambioHotel" icono="equipaje" titulo={t('Mañana cambiáis de hotel')} detalle={`De ${cambioManana.salida.nombre} a ${cambioManana.llegada.nombre}`} />
      )}
      {cambioHoy && (
        <TarjetaConsejos tipo="cambioHotel" icono="equipaje" titulo={t('Hoy cambiáis de hotel')} detalle={`De ${cambioHoy.salida.nombre} a ${cambioHoy.llegada.nombre}`} />
      )}
      {diasSuica(config, datos.alojamientos, datos.trayectos).includes(fecha) && <TarjetaConsejos tipo="suica" icono="tren" titulo={t('Suica y trenes')} />}
      {tiene(config, 'tiempo') && <ConsejoTiempo ciudad={ciudadHoy} />}

      {proximo && (
        <div className="tarjeta proximo">
          <Icono nombre={proximo.tipo === 'trayecto' ? 'tren' : 'reloj'} tamano={22} />
          <span className="texto">
            <span className="etiqueta">{t('Lo siguiente · {zona}', { zona: horaEn(proximo.cuando, config.zona) })}</span>
            <span className="negrita">{proximo.titulo}</span>
          </span>
          <span className="cuando">
            en <Restante hasta={proximo.cuando} desfase={ahora.getTime() - ahoraReal.getTime()} />
          </span>
        </div>
      )}

      <Link to={`/dia/${fecha}/editar`} className="tarjeta enlace">
        {datos.dia?.plan.length ? (
          <ul className="plan">
            {datos.dia.plan.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        ) : (
          <span className="secundario">{t('Sin plan: toca para escribirlo')}</span>
        )}
        {datos.dia?.notas && (
          <p className="pequeno secundario pre" style={{ margin: 0 }}>
            {datos.dia.notas}
          </p>
        )}
        <span className="enlace-editar">
          <Icono nombre="editar" tamano={16} />{t('Editar el día')}</span>
      </Link>

      {tiene(config, 'parques') && <EnlaceParque fecha={fecha} />}

      {tiene(config, 'album') && <FotoDelDia fecha={fecha} foto={datos.dia?.foto} />}

      {verDiario && (
        <TarjetaDiario key={diario.fecha} fecha={diario.fecha} titulo={diario.ayer ? t('¿Qué tal ayer? · {fecha}', { fecha: fechaCorta(diario.fecha) }) : t('¿Qué tal el día?')} />
      )}

      {tiene(config, 'taxfree') && fecha === config.vueltaFecha && <TarjetaTaxFree destacada />}

      {tiene(config, 'presupuesto') && <TarjetaGastosHoy fecha={fecha} />}

      {tiene(config, 'reservas') && (
      <section className="seccion">
        <p className="etiqueta">{t('Reservas de hoy')}</p>
        {reservas.length > 0 && (
          <div className="lista">
            {reservas.map((r) => (
              <FilaReserva key={r.id} reserva={r} mostrarFecha={false} />
            ))}
          </div>
        )}
        <BotonAnadir to={`/reserva/nueva?fecha=${fecha}`} texto={t('Añadir reserva')} />
      </section>
      )}

      <ElementosDelDia fecha={fecha} />

      <section className="seccion">
        <p className="etiqueta">{t('Trayectos')}</p>
        {trayectos.map((t) => (
          <TarjetaTrayecto key={t.id} trayecto={t} />
        ))}
        <BotonAnadir to={`/trayecto/nuevo?fecha=${fecha}`} texto={t('Añadir trayecto')} />
      </section>

      <section className="seccion">
        <p className="etiqueta">{t('¿Cómo llego a…?')}</p>
        <form
          className="buscar-ruta"
          onSubmit={(e) => {
            e.preventDefault();
            if (destino.trim()) window.open(enlaceGoogleMaps(destino.trim()), '_blank', 'noreferrer');
          }}
        >
          <input className="entrada" value={destino} onChange={(e) => setDestino(e.target.value)} placeholder={t('Sitio, estación o dirección')} enterKeyHint="go" />
          <button className="boton boton-icono" aria-label={t('Buscar ruta')}>
            <Icono nombre="ruta" tamano={20} />
          </button>
        </form>
      </section>

      {noche && <TarjetaAlojamiento alojamiento={noche} titulo={t('Esta noche')} />}

      {datos.manana && (
        <Link to={`/dia/${manana}`} className="tarjeta enlace fila-tarjeta">
          <span className="texto">
            <span className="etiqueta">{t('Mañana')}</span>
            <span className="negrita">{datos.manana.titulo || t('Sin plan')}</span>
          </span>
          <Icono nombre="chevron" tamano={20} />
        </Link>
      )}
    </>
  );
}
