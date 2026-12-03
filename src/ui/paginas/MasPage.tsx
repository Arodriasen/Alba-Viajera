import { Fragment, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';

import { tiene } from '@/domain/config';
import { nombreEnFrase } from '@/domain/idiomas';
import { medidos, tituloParques } from '@/domain/viajeros';
import { euros, resumir } from '@/domain/gastos';
import { porComprar } from '@/domain/viaje';

import { useAlba, useConsulta } from '../AlbaViajera';
import { Cabecera, Cargando } from '../componentes/comunes';
import { SelectorIdioma } from '../idioma';
import { Icono, type NombreIcono } from '../componentes/Icono';
import { TarjetasFrases } from './FrasesPage';
import { TarjetasParques } from './ParquesPage';
import { t, tn } from '@/domain/i18n';

/** Todo lo que no cabe en la barra de abajo. */
export function MasPage() {
  const { config } = useAlba();
  const datos = useConsulta(
    async ({ viaje }) => ({
      reservas: await viaje.reservas(),
      gastos: await viaje.gastos(),
      presupuesto: await viaje.presupuesto(),
      fotos: (await viaje.dias()).filter((d) => d.foto).length,
      elementos: await viaje.elementos(),
    }),
    [],
  );
  if (!datos) return <Cargando />;
  const personas = medidos(config.viajeros);
  const pendientes = porComprar(datos.reservas).length;
  const r = resumir(datos.gastos, datos.presupuesto);

  const baldosa = (to: string, icono: NombreIcono, titulo: string, detalle: string, color: string) => (
    <Link to={to} className="baldosa" style={{ '--c': color } as CSSProperties}>
      <span className="icono-categoria">
        <Icono nombre={icono} tamano={22} />
      </span>
      <span className="negrita">{titulo}</span>
      <span className="muy-pequeno secundario">{detalle}</span>
    </Link>
  );

  return (
    <>
      <Cabecera titulo={t('Más')}>
        <Link to="/buscar" className="accion" aria-label={t('Buscar en todo el viaje')}>
          <Icono nombre="buscar" />
        </Link>
      </Cabecera>
      <main className="contenido">
        <div className="baldosas">
          {tiene(config, 'reservas') && baldosa('/reservas', 'ticket', t('Reservas'), pendientes ? `${pendientes} pendientes` : t('Todo comprado'), '#b5476b')}
          {tiene(config, 'presupuesto') && baldosa('/gastos', 'cartera', t('Presupuesto'), `${euros(r.gastado)} de ${euros(r.previsto)}`, '#2d4b73')}
          {tiene(config, 'tiempo') && baldosa('/tiempo', 't_nubes', t('El tiempo'), t('Ahora, por horas y 10 días'), '#2f7f86')}
          {tiene(config, 'avisos') && baldosa('/avisos', 'aviso', t('Avisos'), t('Terremotos, tsunamis, tifones y qué hacer'), '#c8641f')}
          {config.listas.map((l) => {
            const suyos = datos.elementos.filter((e) => e.lista === l.id);
            const quedan = suyos.filter((e) => !e.hecho).length;
            return (
              <Fragment key={l.id}>
                {baldosa(`/lista/${l.id}`, l.icono, l.nombre, !suyos.length ? t('Vacía') : !l.conHecho ? tn(suyos.length, '{n} elemento', '{n} elementos') : quedan ? t('{quedan} por hacer', { quedan }) : t('Todo hecho'), l.color)}
              </Fragment>
            );
          })}
        </div>

        {tiene(config, 'parques') && (
        <section className="apartado-parques">
          <div className="seccion-cabecera">
            <p className="etiqueta">{tituloParques(config.viajeros)}</p>
            {personas.length === 1 && (
              <span className="muy-pequeno secundario">{t('{nombre} mide {altura} cm', { nombre: personas[0].nombre, altura: personas[0].altura })}</span>
            )}
            {personas.length > 1 && <span className="muy-pequeno secundario">{personas.map((x) => `${x.nombre} ${x.altura}`).join(' · ')} cm</span>}
          </div>
          <TarjetasParques />
        </section>
        )}

        {tiene(config, 'frases') && (
        <section className="apartado-parques">
          <div className="seccion-cabecera">
            <p className="etiqueta">{t('Frases útiles en {idiomaDestino}', { idiomaDestino: nombreEnFrase(config.idiomaDestino) })}</p>
            <span className="muy-pequeno secundario">{t('Para enseñar o escuchar')}</span>
          </div>
          <TarjetasFrases />
        </section>
        )}

        {tiene(config, 'album') && (
        <Link to="/album" className="tarjeta enlace fila-tarjeta">
          <span className="icono-redondo verde">
            <Icono nombre="galeria" tamano={20} />
          </span>
          <span className="texto">
            <span className="negrita">{t('Álbum')}</span>
            <span className="pequeno secundario">{tn(datos.fotos, '1 foto del día', '{n} fotos del día')}</span>
          </span>
          <Icono nombre="chevron" tamano={20} />
        </Link>
        )}

        <SelectorIdioma />

        <Link to="/ajustes" className="tarjeta enlace fila-tarjeta">
          <span className="icono-redondo gris">
            <Icono nombre="ajustes" tamano={20} />
          </span>
          <span className="texto">
            <span className="negrita">{t('Ajustes del viaje')}</span>
            <span className="pequeno secundario">{t('Destino, fechas, vuelos, ciudades y qué apartados tiene')}</span>
          </span>
          <Icono nombre="chevron" tamano={20} />
        </Link>

        <Link to="/" className="tarjeta enlace fila-tarjeta">
          <span className="icono-redondo gris">
            <Icono nombre="viajes" tamano={20} />
          </span>
          <span className="texto">
            <span className="negrita">{t('Todos los viajes')}</span>
            <span className="pequeno secundario">{t('Volver a la lista o empezar otro')}</span>
          </span>
          <Icono nombre="chevron" tamano={20} />
        </Link>
      </main>
    </>
  );
}
