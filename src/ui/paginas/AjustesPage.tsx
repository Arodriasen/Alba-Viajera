import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';

import { tiene, type ConfigViaje, type IdParque, type InfoVuelo } from '@/domain/config';
import { hojasDelViaje, nombreDeArchivo } from '@/domain/exportar';
import { IDIOMAS_APP, t, tn } from '@/domain/i18n';
import { parquesDe } from '@/domain/parques';
import { diasEntre, fechaCorta } from '@/domain/viaje';
import { ALTURA_MAX, ALTURA_MIN, nuevoViajeroId } from '@/domain/viajeros';
import { apartadosDe, bandera, tituloDelViaje, zonaValida } from '@/domain/viajes';
import { estadoAvisos, preferenciasAvisos } from '@/infrastructure/avisos';
import { aExcel, guardarArchivo } from '@/infrastructure/excel';

import { useAlba } from '../AlbaViajera';
import { PALETA } from '../ciudades';
import { AvisosDelMovil } from '../componentes/AvisosDelMovil';
import { CampoFecha } from '../componentes/CampoFecha';
import { Cabecera, Cargando } from '../componentes/comunes';
import { Campo, Opciones, useGuardadoSolo } from '../componentes/formulario';
import { Icono, type NombreIcono } from '../componentes/Icono';
import { SelectorIdioma, useIdioma } from '../idioma';
import { ListasDelViaje } from './ListasPage';
import { ElegirApartados, ElegirColor, ElegirIdioma, ElegirPais, ElegirSalida, segunPais, SugerirCiudades, zonaOrigenDe } from './ViajesPage';

/*
 * Ajustes del viaje: un índice corto (sin scroll) y una pantalla por tema. Cada pantalla se guarda sola (sin botón):
 * lee la configuración más reciente y cambia solo lo suyo, así no pisa lo que se haya cambiado en otra pantalla o en el
 * otro móvil. Lo de «En este móvil» (avisos, idioma) no se comparte.
 */

// ───── Índice ─────

function Fila({ to, icono, titulo, detalle }: { to: string; icono: NombreIcono; titulo: string; detalle?: string }) {
  return (
    <Link to={to} className="tarjeta enlace fila-tarjeta">
      <span className="icono-redondo">
        <Icono nombre={icono} tamano={20} />
      </span>
      <span className="texto">
        <span className="negrita">{titulo}</span>
        {detalle && <span className="pequeno secundario recorte">{detalle}</span>}
      </span>
      <Icono nombre="chevron" tamano={20} />
    </Link>
  );
}

function useResumenAvisos(): string {
  const [texto, setTexto] = useState('');
  useEffect(() => {
    void estadoAvisos().then(
      (e) =>
        setTexto(
          e.tipo === 'activo'
            ? t('Activados · {hora}', { hora: preferenciasAvisos().hora })
            : e.tipo === 'bloqueado'
              ? t('Bloqueados en el iPhone')
              : e.tipo === 'noSoportado'
                ? t('Solo con la app instalada')
                : t('Desactivados'),
        ),
      () => undefined,
    );
  }, []);
  return texto;
}

export function AjustesPage() {
  const { config } = useAlba();
  const { idioma } = useIdioma();
  const avisos = useResumenAvisos();
  const japon = config.pais === 'JP' && (tiene(config, 'jrpass') || tiene(config, 'parques'));
  const vuelo = config.vuelos.ida.numero.trim();
  const viajeros = config.viajeros.map((v) => (v.altura !== undefined ? `${v.nombre} ${v.altura} cm` : v.nombre)).join(' · ');

  return (
    <>
      <Cabecera titulo={t('Ajustes del viaje')} atras />
      <main className="contenido">
        <section className="seccion">
          <p className="etiqueta">{t('El viaje')}</p>
          <div className="lista-ajustes">
            <Fila to="/ajustes/viaje" icono="viajes" titulo={t('El viaje')} detalle={`${bandera(config.pais)} ${tituloDelViaje(config.destino, config.nombre)} · ${config.moneda}`} />
            <Fila to="/ajustes/fechas" icono="calendario" titulo={t('Fechas y vuelos')} detalle={[`${fechaCorta(config.inicio)} – ${fechaCorta(config.fin)}`, vuelo, config.salida.ciudad].filter(Boolean).join(' · ')} />
            <Fila to="/ajustes/viajeros" icono="bebe" titulo={t('Quién viaja')} detalle={viajeros || t('Nadie todavía')} />
            <Fila to="/ajustes/apartados" icono="mas_opciones" titulo={t('Qué sale en la app')} detalle={tn(config.apartados.length, '1 apartado', '{n} apartados')} />
            <Fila to="/ajustes/listas" icono="lista" titulo={t('Vuestros apartados')} detalle={config.listas.map((l) => l.nombre).join(' · ') || t('Ninguno todavía')} />
            <Fila to="/ajustes/ciudades" icono="pin" titulo={t('Ciudades')} detalle={config.ciudades.map((c) => c.nombre).join(' · ') || t('Ninguna todavía')} />
            {japon && (
              <Fila
                to="/ajustes/japon"
                icono="parque"
                titulo={t('Japón: JR Pass y parques')}
                detalle={[tiene(config, 'jrpass') ? t('JR Pass desde el {fecha}', { fecha: fechaCorta(config.modulos.japon.jrPass.inicio) }) : '', tiene(config, 'parques') ? t('3 parques') : ''].filter(Boolean).join(' · ')}
              />
            )}
          </div>
        </section>

        <section className="seccion">
          <p className="etiqueta">{t('En este móvil')}</p>
          <div className="lista-ajustes">
            <Fila to="/ajustes/avisos" icono="aviso" titulo={t('Avisos')} detalle={avisos} />
            <Fila to="/ajustes/idioma" icono="internet" titulo={t('Idioma / Language')} detalle={IDIOMAS_APP.find((i) => i.codigo === idioma)?.nombre} />
          </div>
        </section>

        <section className="seccion">
          <p className="etiqueta">{t('Datos')}</p>
          <ExportarExcel />
        </section>

        <BorrarViaje />
      </main>
    </>
  );
}

/** Borrar el viaje: al final, aparte, y pide confirmación antes de hacer nada. */
function BorrarViaje() {
  const { viaje, viajes, fotos, config } = useAlba();
  const navegar = useNavigate();
  const [seguro, setSeguro] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const nombre = tituloDelViaje(config.destino, config.nombre);
  if (!seguro) {
    return (
      <section className="seccion" style={{ marginTop: 24 }}>
        <button type="button" className="boton peligro" onClick={() => setSeguro(true)}>
          <Icono nombre="papelera" tamano={18} />
          {t('Borrar este viaje')}
        </button>
      </section>
    );
  }
  return (
    <section className="tarjeta" role="alertdialog" aria-label={t('Confirmar el borrado')} style={{ marginTop: 24, borderColor: 'var(--shu)' }}>
      <p className="negrita" style={{ margin: 0 }}>{t('¿Seguro que quieres borrar «{nombre}»?', { nombre })}</p>
      <p className="pequeno secundario" style={{ margin: 0 }}>
        {t('Se borra todo lo que tiene (días, hoteles, reservas, gastos, apartados y fotos), también en el otro móvil. No se puede deshacer.')}
      </p>
      <div className="dos-columnas">
        <button type="button" className="boton claro" disabled={borrando} onClick={() => setSeguro(false)}>
          {t('No, dejarlo')}
        </button>
        <button
          type="button"
          className="boton peligro"
          disabled={borrando}
          onClick={async () => {
            setBorrando(true);
            const suyas = await viajes.borrar(viaje.id);
            for (const n of suyas) await fotos.olvidar(n);
            navegar('/', { replace: true });
          }}
        >
          {t('Sí, borrarlo')}
        </button>
      </div>
    </section>
  );
}

// ───── Pantallas ─────

/**
 * Una parte de la configuración que se edita y se guarda sola. `leer` saca lo suyo; `escribir` lo pone sobre la configuración
 * más reciente. Si `validar` da un error, se enseña y no se guarda hasta corregirlo.
 */
function useSeccion<T extends object>(
  leer: (c: ConfigViaje) => T,
  escribir: (c: ConfigViaje, v: T) => ConfigViaje,
  validar?: (v: T) => string | undefined,
  despues?: (antes: ConfigViaje, ahora: ConfigViaje) => Promise<void>,
) {
  const { viaje } = useAlba();
  const [valor, setValor] = useState<T>();
  const [guardado, setGuardado] = useState(false);
  useEffect(() => {
    void viaje.config().then((c) => setValor((v) => v ?? leer(c)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viaje]);
  useGuardadoSolo(valor, async (v) => {
    if (validar?.(v)) return;
    const antes = await viaje.config();
    const ahora = escribir(antes, v);
    await viaje.guardarConfig(ahora);
    if (despues) await despues(antes, ahora);
    setGuardado(true);
  });
  const cambiar = (c: Partial<T>) => {
    setGuardado(false);
    setValor((v) => (v ? { ...v, ...c } : v));
  };
  return { valor, cambiar, error: valor ? validar?.(valor) : undefined, guardado };
}

function Pantalla({ titulo, error, guardado, compartido = true, children }: { titulo: string; error?: string; guardado?: boolean; compartido?: boolean; children: ReactNode }) {
  return (
    <>
      <Cabecera titulo={titulo} atras />
      <main className="contenido">
        <div className="formulario">
          {compartido && (
            <p className="muy-pequeno secundario" style={{ margin: 0 }}>
              {guardado ? t('Guardado ✓ · llega también al otro móvil') : t('Se guarda solo y llega también al otro móvil.')}
            </p>
          )}
          {error && <p className="error">{error}</p>}
          {children}
        </div>
      </main>
    </>
  );
}

const campoFecha = (valor: string, al: (v: string) => void) => <CampoFecha valor={valor} alCambiar={(v) => v && al(v)} />;
const campoHora = (valor: string, al: (v: string) => void) => (
  <input className="entrada" type="time" value={valor} onChange={(e) => e.target.value && al(e.target.value)} />
);

type DatosViaje = Pick<ConfigViaje, 'destino' | 'nombre' | 'pais' | 'moneda' | 'simbolo' | 'zona' | 'color' | 'apartados' | 'idiomaDestino'>;

function AjusteViaje() {
  const { viaje } = useAlba();
  const s = useSeccion<DatosViaje>(
    (c) => ({ destino: c.destino, nombre: c.nombre, pais: c.pais, moneda: c.moneda, simbolo: c.simbolo, zona: c.zona, color: c.color, apartados: c.apartados, idiomaDestino: c.idiomaDestino }),
    (c, v) => {
      // Lo que solo vale en un país se quita si el país cambia.
      const validos = new Set(apartadosDe(v.pais).map((a) => a.id));
      return {
        ...c,
        ...v,
        destino: v.destino.trim(),
        nombre: v.nombre.trim(),
        simbolo: v.simbolo.trim() || (v.pais === 'JP' ? '日本' : '✈️'),
        apartados: v.apartados.filter((a) => validos.has(a)),
      };
    },
    (v) =>
      !v.destino.trim()
        ? t('Falta el destino.')
        : !/^[A-Z]{3}$/.test(v.moneda)
          ? t('La moneda va con su código de 3 letras (EUR, USD, JPY…).')
          : !zonaValida(v.zona)
            ? t('La zona horaria no es válida (por ejemplo, Europe/Rome).')
            : undefined,
    // Los avisos con hora de los apartados van en la hora del destino: si cambia la zona, se recalculan.
    async (antes, ahora) => {
      if (antes.zona !== ahora.zona) await viaje.recalcularAvisos();
    },
  );
  if (!s.valor) return <Cargando />;
  const v = s.valor;
  const japon = v.pais === 'JP';
  return (
    <Pantalla titulo={t('El viaje')} error={s.error} guardado={s.guardado}>
      <Campo etiqueta={t('Destino')} ayuda={t('Se llama «{form}».', { form: tituloDelViaje(v.destino, v.nombre) })}>
        <input className="entrada" value={v.destino} onChange={(e) => s.cambiar({ destino: e.target.value })} />
      </Campo>
      <Campo etiqueta={t('Nombre del viaje (opcional)')} ayuda={t('Si lo dejas vacío, se llama «{destino}».', { destino: tituloDelViaje(v.destino) })}>
        <input className="entrada" value={v.nombre} maxLength={60} placeholder={tituloDelViaje(v.destino)} onChange={(e) => s.cambiar({ nombre: e.target.value })} />
      </Campo>
      <Campo etiqueta={t('País')}>
        <ElegirPais
          valor={v.pais}
          alCambiar={(c) => {
            const p = segunPais(c);
            // Al cambiar de país se proponen su moneda, su hora y su símbolo; los apartados se respetan si siguen valiendo.
            const validos = new Set(apartadosDe(c).map((a) => a.id));
            s.cambiar({ ...p, apartados: v.apartados.filter((a) => validos.has(a)) });
          }}
        />
      </Campo>
      <div className="dos-columnas">
        <Campo etiqueta={t('Moneda')}>
          <input className="entrada" value={v.moneda} maxLength={3} autoCapitalize="characters" onChange={(e) => s.cambiar({ moneda: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') })} />
        </Campo>
        <Campo etiqueta={japon ? t('Kanji de portada') : t('Símbolo de portada')}>
          <input className="entrada" lang={japon ? 'ja' : undefined} value={v.simbolo} maxLength={8} onChange={(e) => s.cambiar({ simbolo: e.target.value })} />
        </Campo>
      </div>
      <Campo etiqueta={t('Hora del destino')} ayuda={t('Zona horaria; se pone sola al elegir el país.')}>
        <input className="entrada" value={v.zona} onChange={(e) => s.cambiar({ zona: e.target.value.trim() })} />
      </Campo>
      <div className="campo">
        <span>{t('Color')}</span>
        <ElegirColor valor={v.color} alCambiar={(color) => s.cambiar({ color })} etiqueta={t('Color del viaje')} />
      </div>
    </Pantalla>
  );
}

type DatosFechas = Pick<ConfigViaje, 'salida' | 'zonaOrigen' | 'inicio' | 'horaSalida' | 'vueltaFecha' | 'horaVuelta' | 'fin' | 'vuelos'>;

function AjusteFechas() {
  const s = useSeccion<DatosFechas>(
    (c) => ({ salida: c.salida, zonaOrigen: c.zonaOrigen, inicio: c.inicio, horaSalida: c.horaSalida, vueltaFecha: c.vueltaFecha, horaVuelta: c.horaVuelta, fin: c.fin, vuelos: c.vuelos }),
    (c, v) => ({ ...c, ...v, salida: { ...v.salida, ciudad: v.salida.ciudad.trim() } }),
    (v) => (v.fin < v.inicio ? t('La vuelta no puede ser antes de la salida.') : !v.salida.ciudad.trim() ? t('Falta la ciudad de salida.') : undefined),
  );
  if (!s.valor) return <Cargando />;
  const v = s.valor;
  const dias = diasEntre(v.inicio, v.fin) + 1;
  return (
    <Pantalla titulo={t('Fechas y vuelos')} error={s.error} guardado={s.guardado}>
      <section className="tarjeta">
        <p className="etiqueta">{t('Desde dónde salís')}</p>
        <ElegirSalida valor={v.salida} alCambiar={(salida) => s.cambiar({ salida, zonaOrigen: zonaOrigenDe(salida) })} />
      </section>
      <section className="tarjeta">
        <p className="etiqueta">{t('Fechas')}</p>
        <div className="dos-columnas">
          <Campo etiqueta={t('Salida')}>{campoFecha(v.inicio, (inicio) => s.cambiar({ inicio }))}</Campo>
          <Campo etiqueta={t('Hora ({trim})', { trim: v.salida.ciudad.trim() || 'salida' })}>{campoHora(v.horaSalida, (horaSalida) => s.cambiar({ horaSalida }))}</Campo>
          <Campo etiqueta={t('Vuelo de vuelta')}>{campoFecha(v.vueltaFecha, (vueltaFecha) => s.cambiar({ vueltaFecha }))}</Campo>
          <Campo etiqueta={t('Hora (allí)')}>{campoHora(v.horaVuelta, (horaVuelta) => s.cambiar({ horaVuelta }))}</Campo>
        </div>
        <Campo etiqueta={t('Llegada a casa')} ayuda={tn(dias, 'El viaje tiene 1 día en la app.', 'El viaje tiene {n} días en la app.')}>
          {campoFecha(v.fin, (fin) => s.cambiar({ fin }))}
        </Campo>
      </section>
      <section className="tarjeta">
        <p className="etiqueta">{t('Vuelos')}</p>
        {(['ida', 'vuelta'] as const).map((tramo) => {
          const vuelo = v.vuelos[tramo];
          const poner = (c: Partial<InfoVuelo>) => s.cambiar({ vuelos: { ...v.vuelos, [tramo]: { ...vuelo, ...c } } });
          return (
            <div key={tramo} className="dos-columnas">
              <Campo etiqueta={tramo === 'ida' ? t('Nº de vuelo de ida') : t('Nº de vuelo de vuelta')}>
                <input className="entrada" value={vuelo.numero} placeholder={t('IB 6801')} autoCapitalize="characters" onChange={(e) => poner({ numero: e.target.value })} />
              </Campo>
              <Campo etiqueta={t('Terminal')}>
                <input className="entrada" value={vuelo.terminal} placeholder={t('T4S')} onChange={(e) => poner({ terminal: e.target.value })} />
              </Campo>
              <div style={{ gridColumn: '1 / -1' }}>
                <Campo etiqueta={t('Aerolínea')}>
                  <input className="entrada" value={vuelo.aerolinea} placeholder={t('Iberia')} onChange={(e) => poner({ aerolinea: e.target.value })} />
                </Campo>
              </div>
            </div>
          );
        })}
        <Campo etiqueta={t('La facturación online abre')} ayuda={t('Horas antes de cada vuelo (mirad vuestra reserva). Desde entonces, el vuelo sale en Hoy.')}>
          <span className="euros-entrada">
            <input
              className="entrada"
              type="number"
              inputMode="numeric"
              min={1}
              max={168}
              value={v.vuelos.facturacionHoras}
              onChange={(e) => {
                const h = Number(e.target.value);
                if (Number.isFinite(h) && h >= 1 && h <= 168) s.cambiar({ vuelos: { ...v.vuelos, facturacionHoras: Math.round(h) } });
              }}
            />
            <span>{t('h antes')}</span>
          </span>
        </Campo>
        <p className="muy-pequeno secundario" style={{ margin: 0 }}>{t('Número, terminal y aerolínea son opcionales. En Hoy, el vuelo sale cuando se abre la facturación y el día del vuelo, con un enlace a su estado.')}</p>
      </section>
    </Pantalla>
  );
}

function AjusteViajeros() {
  const s = useSeccion<Pick<ConfigViaje, 'viajeros'>>(
    (c) => ({ viajeros: c.viajeros }),
    (c, v) => ({ ...c, viajeros: v.viajeros.filter((x) => x.nombre.trim()).map((x) => ({ ...x, nombre: x.nombre.trim() })) }),
  );
  if (!s.valor) return <Cargando />;
  const lista = s.valor.viajeros;
  const cambiarViajero = (i: number, c: Partial<ConfigViaje['viajeros'][number]>) => s.cambiar({ viajeros: lista.map((x, j) => (j === i ? { ...x, ...c } : x)) });
  return (
    <Pantalla titulo={t('Quién viaja')} guardado={s.guardado}>
      <p className="muy-pequeno secundario" style={{ margin: 0 }}>
        {t('La altura es opcional. Quien la tenga (adultos y niños por igual) sale en los parques: qué puede montar cada uno.')}
      </p>
      {lista.map((v, i) => (
        <div key={v.id} className="fila-viajero">
          <input className="entrada" value={v.nombre} aria-label={t('Nombre')} placeholder={t('Nombre')} onChange={(e) => cambiarViajero(i, { nombre: e.target.value })} />
          <span className="euros-entrada">
            <input
              className="entrada"
              type="number"
              inputMode="numeric"
              min={ALTURA_MIN}
              max={ALTURA_MAX}
              aria-label={t('Altura de {v} en centímetros', { v: v.nombre || t('este viajero') })}
              placeholder={t('Altura')}
              value={v.altura ?? ''}
              onChange={(e) => {
                const cm = Number(e.target.value);
                cambiarViajero(i, { altura: e.target.value && Number.isFinite(cm) ? cm : undefined });
              }}
            />
            <span>{t('cm')}</span>
          </span>
          <button
            type="button"
            className="accion-foto peligro"
            aria-label={t('Quitar a {v}', { v: v.nombre || t('este viajero') })}
            onClick={() => {
              if (v.nombre.trim() && !window.confirm(t('¿Quitar a {v} de este viaje?', { v: v.nombre }))) return;
              s.cambiar({ viajeros: lista.filter((_, j) => j !== i) });
            }}
          >
            <Icono nombre="papelera" tamano={20} />
          </button>
        </div>
      ))}
      <button type="button" className="boton anadir" onClick={() => s.cambiar({ viajeros: [...lista, { id: nuevoViajeroId(), nombre: '' }] })}>
        <Icono nombre="mas" tamano={18} />
        {t('Añadir viajero')}
      </button>
    </Pantalla>
  );
}

function AjusteApartados() {
  const { config } = useAlba();
  const s = useSeccion<Pick<ConfigViaje, 'apartados' | 'idiomaOrigen' | 'idiomaDestino'>>(
    (c) => ({ apartados: c.apartados, idiomaOrigen: c.idiomaOrigen, idiomaDestino: c.idiomaDestino }),
    (c, v) => {
      const validos = new Set(apartadosDe(c.pais).map((a) => a.id));
      return { ...c, ...v, apartados: v.apartados.filter((a) => validos.has(a)) };
    },
  );
  if (!s.valor) return <Cargando />;
  const v = s.valor;
  return (
    <Pantalla titulo={t('Qué sale en la app')} guardado={s.guardado}>
      <p className="muy-pequeno secundario" style={{ margin: 0 }}>{t('Hoy, el itinerario y los hoteles van siempre. Quitar un apartado no borra lo que tenga: vuelve al activarlo.')}</p>
      <ElegirApartados pais={config.pais} viajeros={config.viajeros} valor={v.apartados} alCambiar={(apartados) => s.cambiar({ apartados })} />
      {v.apartados.includes('frases') && (
        <section className="tarjeta">
          <p className="etiqueta">{t('Frases útiles')}</p>
          <div className="dos-columnas">
            <Campo etiqueta={t('Frases desde')}>
              <ElegirIdioma etiqueta={t('Vuestro idioma')} valor={v.idiomaOrigen} alCambiar={(idiomaOrigen) => s.cambiar({ idiomaOrigen })} />
            </Campo>
            <Campo etiqueta={t('Traducidas al')}>
              <ElegirIdioma etiqueta={t('Idioma de allí')} valor={v.idiomaDestino} alCambiar={(idiomaDestino) => s.cambiar({ idiomaDestino })} />
            </Campo>
          </div>
        </section>
      )}
    </Pantalla>
  );
}

function AjusteListas() {
  return (
    <Pantalla titulo={t('Vuestros apartados')}>
      <p className="muy-pequeno secundario" style={{ margin: 0 }}>
        {t('Listas a vuestra medida (checklist, compras, entradas, vuelos…). Salen en Más. Cada una con sus campos: tócalos en «Cambiar campos».')}
      </p>
      <ListasDelViaje />
    </Pantalla>
  );
}

function AjusteCiudades() {
  const { config } = useAlba();
  const japon = config.pais === 'JP';
  const simboloCiudad = japon ? '旅' : '✈︎';
  const s = useSeccion<Pick<ConfigViaje, 'ciudades'>>(
    (c) => ({ ciudades: c.ciudades }),
    // Las que están a medio escribir (sin nombre) no se guardan todavía.
    (c, v) => ({ ...c, ciudades: v.ciudades.filter((x) => x.nombre.trim()).map((x) => ({ ...x, nombre: x.nombre.trim(), kanji: x.kanji.trim() || simboloCiudad })) }),
  );
  if (!s.valor) return <Cargando />;
  const ciudades = s.valor.ciudades;
  const cambiarCiudad = (i: number, c: Partial<ConfigViaje['ciudades'][number]>) => s.cambiar({ ciudades: ciudades.map((x, j) => (j === i ? { ...x, ...c } : x)) });
  return (
    <Pantalla titulo={t('Ciudades')} guardado={s.guardado}>
      <p className="muy-pequeno secundario" style={{ margin: 0 }}>
        {japon
          ? t('El color y el kanji de cada ciudad en las portadas y en el itinerario. Una ciudad que no esté aquí sale con un color automático.')
          : t('El color y el símbolo de cada ciudad en las portadas y en el itinerario. Una ciudad que no esté aquí sale con un color automático.')}
      </p>
      {ciudades.map((c, i) => (
        <div key={i} className="ajuste-ciudad tarjeta">
          <div className="fila-ciudad">
            <input
              className="entrada kanji-entrada"
              lang={japon ? 'ja' : undefined}
              value={c.kanji}
              aria-label={japon ? t('Kanji') : t('Símbolo')}
              maxLength={4}
              onChange={(e) => cambiarCiudad(i, { kanji: e.target.value })}
              style={{ color: c.color }}
            />
            <input
              className="entrada"
              value={c.nombre}
              aria-label={t('Nombre de la ciudad')}
              placeholder={t('Ciudad')}
              onChange={(e) => cambiarCiudad(i, { nombre: e.target.value, lat: undefined, lon: undefined, pref: undefined, zona: undefined })}
            />
            <button type="button" className="accion-foto peligro" aria-label={t('Quitar {c}', { c: c.nombre })} onClick={() => s.cambiar({ ciudades: ciudades.filter((_, j) => j !== i) })}>
              <Icono nombre="papelera" tamano={20} />
            </button>
          </div>
          <ElegirColor valor={c.color} alCambiar={(color) => cambiarCiudad(i, { color })} etiqueta={t('Color de {c}', { c: c.nombre })} />
        </div>
      ))}
      <SugerirCiudades
        pais={config.pais}
        excluir={ciudades.map((c) => c.nombre)}
        alElegir={(nombre) => s.cambiar({ ciudades: [...ciudades, { nombre, kanji: simboloCiudad, color: PALETA[ciudades.length % PALETA.length] }] })}
      />
      <button type="button" className="boton anadir" onClick={() => s.cambiar({ ciudades: [...ciudades, { nombre: '', kanji: simboloCiudad, color: PALETA[ciudades.length % PALETA.length] }] })}>
        <Icono nombre="mas" tamano={18} />
        {t('Añadir ciudad')}
      </button>
    </Pantalla>
  );
}

function AjusteJapon() {
  const { config } = useAlba();
  const s = useSeccion<Pick<ConfigViaje, 'modulos'>>(
    (c) => ({ modulos: c.modulos }),
    (c, v) => ({ ...c, modulos: v.modulos }),
  );
  if (!s.valor) return <Cargando />;
  const japonForm = s.valor.modulos.japon;
  const cambiarJapon = (c: Partial<typeof japonForm>) => s.cambiar({ modulos: { ...s.valor!.modulos, japon: { ...japonForm, ...c } } });
  const cambiarParque = (id: IdParque, c: Partial<(typeof japonForm.parques)[IdParque]>) => cambiarJapon({ parques: { ...japonForm.parques, [id]: { ...japonForm.parques[id], ...c } } });
  return (
    <Pantalla titulo={t('Japón: JR Pass y parques')} guardado={s.guardado}>
      {tiene(config, 'jrpass') && (
        <section className="tarjeta">
          <p className="etiqueta">{t('JR Pass')}</p>
          <Campo etiqueta={t('Primer día')}>{campoFecha(japonForm.jrPass.inicio, (inicio) => cambiarJapon({ jrPass: { ...japonForm.jrPass, inicio } }))}</Campo>
          <div className="campo">
            <span>{t('Días')}</span>
            <Opciones
              valor={String(japonForm.jrPass.dias)}
              alCambiar={(d) => cambiarJapon({ jrPass: { ...japonForm.jrPass, dias: Number(d) } })}
              opciones={['7', '14', '21'].map((d) => ({ valor: d, texto: t('{d} días', { d }) }))}
            />
          </div>
        </section>
      )}
      {tiene(config, 'parques') && (
        <section className="tarjeta">
          <p className="etiqueta">{t('Parques')}</p>
          <p className="muy-pequeno secundario" style={{ margin: 0 }}>
            <Link to="/ajustes/viajeros">{t('Las alturas, en «Quién viaja»')}</Link>
          </p>
          {parquesDe({ ...config, modulos: s.valor.modulos }).map((p) => (
            <div key={p.id} className="ajuste-parque" style={{ '--c': p.color } as CSSProperties}>
              <span className="negrita">
                <span className="kanji-peq">{p.kanji}</span> {p.nombre}
              </span>
              <Campo etiqueta={t('Día')}>{campoFecha(p.fecha, (f) => cambiarParque(p.id, { fecha: f }))}</Campo>
              <Campo etiqueta={t('Al entrar')}>
                <textarea className="entrada" rows={3} value={p.primero} onChange={(e) => cambiarParque(p.id, { primero: e.target.value })} />
              </Campo>
            </div>
          ))}
        </section>
      )}
    </Pantalla>
  );
}

/** /ajustes/:seccion */
export function AjusteSeccionPage() {
  const { seccion } = useParams();
  switch (seccion) {
    case 'viaje':
      return <AjusteViaje />;
    case 'fechas':
      return <AjusteFechas />;
    case 'viajeros':
      return <AjusteViajeros />;
    case 'apartados':
      return <AjusteApartados />;
    case 'listas':
      return <AjusteListas />;
    case 'ciudades':
      return <AjusteCiudades />;
    case 'japon':
      return <AjusteJapon />;
    case 'avisos':
      return (
        <Pantalla titulo={t('Avisos')} compartido={false}>
          <AvisosDelMovil />
        </Pantalla>
      );
    case 'idioma':
      return (
        <Pantalla titulo={t('Idioma / Language')} compartido={false}>
          <SelectorIdioma />
        </Pantalla>
      );
    default:
      return <Navigate to="/ajustes" replace />;
  }
}

/** Todo el viaje en un Excel (una hoja por apartado), con lo guardado ahora (no lo que se esté editando arriba). */
export function ExportarExcel() {
  const { viaje, hoy } = useAlba();
  const [estado, setEstado] = useState<'listo' | 'preparando' | 'hecho'>('listo');
  const [error, setError] = useState<string>();

  const exportar = async () => {
    setEstado('preparando');
    setError(undefined);
    try {
      const config = await viaje.config();
      const hojas = hojasDelViaje({
        config,
        dias: await viaje.dias(),
        alojamientos: await viaje.alojamientos(),
        trayectos: await viaje.trayectos(),
        reservas: await viaje.reservas(),
        gastos: await viaje.gastos(),
        presupuesto: await viaje.presupuesto(),
        elementos: await viaje.elementos(),
        diario: await viaje.diarios(),
      });
      await guardarArchivo(await aExcel(hojas), nombreDeArchivo(config.destino, hoy, config.nombre));
      setEstado('hecho');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('No se ha podido preparar el Excel'));
      setEstado('listo');
    }
  };

  return (
    <section className="tarjeta fila-tarjeta">
      <span className="icono-redondo verde">
        <Icono nombre="excel" tamano={20} />
      </span>
      <span className="texto">
        <span className="negrita">{t('Exportar a Excel')}</span>
        <span className="pequeno secundario">
          {estado === 'hecho' ? t('Hecho. Puedes volver a exportarlo cuando quieras.') : t('Itinerario, hoteles, trayectos, reservas, gastos y listas, cada uno en su hoja.')}
        </span>
        {error && <span className="pequeno error">{error}</span>}
      </span>
      <button type="button" className="accion-texto" disabled={estado === 'preparando'} onClick={() => void exportar()}>
        {estado === 'preparando' ? t('Preparando…') : t('Exportar')}
      </button>
    </section>
  );
}
