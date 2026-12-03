import { useEffect, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';

import { tiene, type ConfigViaje, type IdParque, type InfoVuelo } from '@/domain/config';
import { parquesDe } from '@/domain/parques';
import { diasEntre } from '@/domain/viaje';
import { hojasDelViaje, nombreDeArchivo } from '@/domain/exportar';
import { apartadosDe, tituloDelViaje, zonaValida } from '@/domain/viajes';
import { ALTURA_MAX, ALTURA_MIN, nuevoViajeroId } from '@/domain/viajeros';
import { aExcel, guardarArchivo } from '@/infrastructure/excel';

import { useAlba } from '../AlbaViajera';
import { PALETA } from '../ciudades';
import { Cabecera, Cargando } from '../componentes/comunes';
import { Campo, Opciones } from '../componentes/formulario';
import { Icono } from '../componentes/Icono';
import { CampoFecha } from '../componentes/CampoFecha';
import { AvisosDelMovil } from '../componentes/AvisosDelMovil';
import { ListasDelViaje } from './ListasPage';
import { ElegirApartados, ElegirColor, ElegirIdioma, ElegirPais, ElegirSalida, segunPais, SugerirCiudades, zonaOrigenDe } from './ViajesPage';
import { t } from '@/domain/i18n';

/** Ajustes del viaje abierto: destino, apartados, fechas, vuelos, JR Pass, parques y ciudades. Se comparten entre los dos móviles. */
export function AjustesPage() {
  const { viaje, viajes, fotos } = useAlba();
  const navegar = useNavigate();
  const [form, setForm] = useState<ConfigViaje>();
  const [error, setError] = useState<string>();

  // Se carga una vez; después el formulario es nuestro (no lo pisa un cambio que llegue a medias).
  useEffect(() => {
    void viaje.config().then((c) => setForm((f) => f ?? c));
  }, [viaje]);
  if (!form) return <Cargando />;

  const cambiar = (c: Partial<ConfigViaje>) => setForm({ ...form, ...c });
  const japonForm = form.modulos.japon;
  const cambiarJapon = (c: Partial<typeof japonForm>) => cambiar({ modulos: { ...form.modulos, japon: { ...japonForm, ...c } } });
  const cambiarParque = (id: IdParque, c: Partial<typeof japonForm.parques[IdParque]>) =>
    cambiarJapon({ parques: { ...japonForm.parques, [id]: { ...japonForm.parques[id], ...c } } });
  const cambiarCiudad = (i: number, c: Partial<ConfigViaje['ciudades'][number]>) =>
    cambiar({ ciudades: form.ciudades.map((x, j) => (j === i ? { ...x, ...c } : x)) });
  const cambiarViajero = (i: number, c: Partial<ConfigViaje['viajeros'][number]>) =>
    cambiar({ viajeros: form.viajeros.map((x, j) => (j === i ? { ...x, ...c } : x)) });
  const japon = form.pais === 'JP';
  const simboloCiudad = japon ? '旅' : '✈︎';

  const guardar = async () => {
    if (!form.destino.trim()) return setError(t('Falta el destino.'));
    if (form.fin < form.inicio) return setError(t('La vuelta no puede ser antes de la salida.'));
    if (form.ciudades.some((c) => !c.nombre.trim())) return setError(t('Hay una ciudad sin nombre.'));
    if (!/^[A-Z]{3}$/.test(form.moneda)) return setError(t('La moneda va con su código de 3 letras (EUR, USD, JPY…).'));
    if (!zonaValida(form.zona)) return setError(t('La zona horaria no es válida (por ejemplo, Europe/Rome).'));
    if (!form.salida.ciudad.trim()) return setError(t('Falta la ciudad de salida.'));
    setError(undefined);
    // Los apartados vuestros se guardan solos al tocarlos: aquí se respetan tal como estén.
    const { listas } = await viaje.config();
    // Lo que solo vale en Japón se quita si el país ya no es Japón.
    const validos = new Set(apartadosDe(form.pais).map((a) => a.id));
    await viaje.guardarConfig({
      ...form,
      destino: form.destino.trim(),
      nombre: form.nombre.trim(),
      salida: { ...form.salida, ciudad: form.salida.ciudad.trim() },
      simbolo: form.simbolo.trim() || (japon ? '日本' : '✈️'),
      apartados: form.apartados.filter((a) => validos.has(a)),
      listas,
      viajeros: form.viajeros.filter((v) => v.nombre.trim()).map((v) => ({ ...v, nombre: v.nombre.trim() })),
      ciudades: form.ciudades.map((c) => ({ ...c, nombre: c.nombre.trim(), kanji: c.kanji.trim() || simboloCiudad })),
    });
    navegar(-1);
  };

  const borrarViaje = async () => {
    if (!window.confirm(t('¿Borrar «{form}» con todo lo que tiene (días, hoteles, reservas, gastos y fotos)? Se borrará también en el otro móvil y no se puede deshacer.', { form: tituloDelViaje(form.destino, form.nombre) }))) return;
    const suyas = await viajes.borrar(viaje.id);
    for (const nombre of suyas) await fotos.olvidar(nombre);
    navegar('/', { replace: true });
  };

  const fecha = (valor: string, al: (v: string) => void) => (
    <CampoFecha valor={valor} alCambiar={(v) => v && al(v)} />
  );
  const hora = (valor: string, al: (v: string) => void) => (
    <input className="entrada" type="time" value={valor} onChange={(e) => e.target.value && al(e.target.value)} />
  );
  const dias = diasEntre(form.inicio, form.fin) + 1;

  return (
    <>
      <Cabecera titulo={t('Ajustes del viaje')} atras />
      <main className="contenido">
        <form
          className="formulario"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <section className="tarjeta">
            <p className="etiqueta">{t('El viaje')}</p>
            <Campo etiqueta={t('Destino')} ayuda={t('Se llama «{form}».', { form: tituloDelViaje(form.destino, form.nombre) })}>
              <input className="entrada" value={form.destino} onChange={(e) => cambiar({ destino: e.target.value })} />
            </Campo>
            <Campo etiqueta={t('Nombre del viaje (opcional)')} ayuda={t('Si lo dejas vacío, se llama «{destino}».', { destino: tituloDelViaje(form.destino) })}>
              <input className="entrada" value={form.nombre} maxLength={60} placeholder={tituloDelViaje(form.destino)} onChange={(e) => cambiar({ nombre: e.target.value })} />
            </Campo>
            <Campo etiqueta={t('País')}>
              <ElegirPais
                valor={form.pais}
                alCambiar={(c) => {
                  const p = segunPais(c);
                  // Al cambiar de país se proponen su moneda, su hora y su símbolo; los apartados se respetan si siguen valiendo.
                  const validos = new Set(apartadosDe(c).map((a) => a.id));
                  cambiar({ ...p, apartados: form.apartados.filter((a) => validos.has(a)) });
                }}
              />
            </Campo>
            <div className="dos-columnas">
              <Campo etiqueta={t('Moneda')}>
                <input
                  className="entrada"
                  value={form.moneda}
                  maxLength={3}
                  autoCapitalize="characters"
                  onChange={(e) => cambiar({ moneda: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') })}
                />
              </Campo>
              <Campo etiqueta={japon ? t('Kanji de portada') : t('Símbolo de portada')}>
                <input className="entrada" lang={japon ? 'ja' : undefined} value={form.simbolo} maxLength={8} onChange={(e) => cambiar({ simbolo: e.target.value })} />
              </Campo>
            </div>
            <Campo etiqueta={t('Hora del destino')} ayuda={t('Zona horaria; se pone sola al elegir el país.')}>
              <input className="entrada" value={form.zona} onChange={(e) => cambiar({ zona: e.target.value.trim() })} />
            </Campo>
            <div className="campo">
              <span>{t('Color')}</span>
              <ElegirColor valor={form.color} alCambiar={(color) => cambiar({ color })} etiqueta={t('Color del viaje')} />
            </div>
          </section>

          <section className="tarjeta">
            <p className="etiqueta">{t('Quién viaja')}</p>
            <p className="muy-pequeno secundario" style={{ margin: 0 }}>
              {tiene(form, 'parques')
                ? t('La altura solo se usa en los parques (qué atracciones se pueden montar); es opcional.')
                : t('Los nombres de quienes viajan. La altura es opcional y solo sirve en los parques.')}
            </p>
            {form.viajeros.map((v, i) => (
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
                  onClick={() => cambiar({ viajeros: form.viajeros.filter((_, j) => j !== i) })}
                >
                  <Icono nombre="papelera" tamano={20} />
                </button>
              </div>
            ))}
            <button type="button" className="boton anadir" onClick={() => cambiar({ viajeros: [...form.viajeros, { id: nuevoViajeroId(), nombre: '' }] })}>
              <Icono nombre="mas" tamano={18} />{t('Añadir viajero')}</button>
          </section>

          <section className="tarjeta">
            <p className="etiqueta">{t('Apartados')}</p>
            <p className="muy-pequeno secundario" style={{ margin: 0 }}>{t('Hoy, el itinerario y los hoteles van siempre. Quitar un apartado no borra lo que tenga: vuelve al activarlo.')}</p>
            <ElegirApartados pais={form.pais} viajeros={form.viajeros} valor={form.apartados} alCambiar={(apartados) => cambiar({ apartados })} />
            {form.apartados.includes('frases') && (
              <div className="dos-columnas">
                <Campo etiqueta={t('Frases desde')}>
                  <ElegirIdioma etiqueta={t('Vuestro idioma')} valor={form.idiomaOrigen} alCambiar={(idiomaOrigen) => cambiar({ idiomaOrigen })} />
                </Campo>
                <Campo etiqueta={t('Traducidas al')}>
                  <ElegirIdioma etiqueta={t('Idioma de allí')} valor={form.idiomaDestino} alCambiar={(idiomaDestino) => cambiar({ idiomaDestino })} />
                </Campo>
              </div>
            )}
          </section>

          <section className="tarjeta">
            <p className="etiqueta">{t('Desde dónde salís')}</p>
            <ElegirSalida valor={form.salida} alCambiar={(salida) => cambiar({ salida, zonaOrigen: zonaOrigenDe(salida) })} />
          </section>

          <section className="tarjeta">
            <p className="etiqueta">{t('Apartados vuestros')}</p>
            <p className="muy-pequeno secundario" style={{ margin: 0 }}>{t('Listas con casilla, precio orientativo, tienda y ciudad. Salen en Más. Se guardan al momento.')}</p>
            <ListasDelViaje />
          </section>

          <section className="tarjeta">
            <p className="etiqueta">{t('Vuelos')}</p>
            <div className="dos-columnas">
              <Campo etiqueta={t('Salida')}>{fecha(form.inicio, (inicio) => cambiar({ inicio }))}</Campo>
              <Campo etiqueta={t('Hora ({trim})', { trim: form.salida.ciudad.trim() || 'salida' })}>{hora(form.horaSalida, (horaSalida) => cambiar({ horaSalida }))}</Campo>
              <Campo etiqueta={t('Vuelo de vuelta')}>{fecha(form.vueltaFecha, (vueltaFecha) => cambiar({ vueltaFecha }))}</Campo>
              <Campo etiqueta={t('Hora (allí)')}>{hora(form.horaVuelta, (horaVuelta) => cambiar({ horaVuelta }))}</Campo>
            </div>
            <Campo etiqueta={t('Llegada a casa')} ayuda={`El viaje tiene ${dias} ${dias === 1 ? t('día') : t('días')} en la app.`}>
              {fecha(form.fin, (fin) => cambiar({ fin }))}
            </Campo>
            {(['ida', 'vuelta'] as const).map((tramo) => {
              const vuelo = form.vuelos[tramo];
              const poner = (c: Partial<InfoVuelo>) => cambiar({ vuelos: { ...form.vuelos, [tramo]: { ...vuelo, ...c } } });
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
                  value={form.vuelos.facturacionHoras}
                  onChange={(e) => {
                    const h = Number(e.target.value);
                    if (Number.isFinite(h) && h >= 1 && h <= 168) cambiar({ vuelos: { ...form.vuelos, facturacionHoras: Math.round(h) } });
                  }}
                />
                <span>{t('h antes')}</span>
              </span>
            </Campo>
            <p className="muy-pequeno secundario" style={{ margin: 0 }}>{t('Número, terminal y aerolínea son opcionales. En Hoy, el vuelo sale cuando se abre la facturación y el día del vuelo, con un enlace a su estado.')}</p>
          </section>

          {tiene(form, 'jrpass') && (
            <section className="tarjeta">
              <p className="etiqueta">{t('JR Pass')}</p>
              <Campo etiqueta={t('Primer día')}>{fecha(japonForm.jrPass.inicio, (inicio) => cambiarJapon({ jrPass: { ...japonForm.jrPass, inicio } }))}</Campo>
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

          {tiene(form, 'parques') && (
            <section className="tarjeta">
              <p className="etiqueta">{t('Parques')}</p>
              {parquesDe(form).map((p) => (
                <div key={p.id} className="ajuste-parque" style={{ '--c': p.color } as CSSProperties}>
                  <span className="negrita">
                    <span className="kanji-peq">{p.kanji}</span> {p.nombre}
                  </span>
                  <Campo etiqueta={t('Día')}>{fecha(p.fecha, (f) => cambiarParque(p.id, { fecha: f }))}</Campo>
                  <Campo etiqueta={t('Al entrar')}>
                    <textarea className="entrada" rows={3} value={p.primero} onChange={(e) => cambiarParque(p.id, { primero: e.target.value })} />
                  </Campo>
                </div>
              ))}
            </section>
          )}

          <section className="tarjeta">
            <p className="etiqueta">{t('Ciudades')}</p>
            <p className="muy-pequeno secundario" style={{ margin: 0 }}>
              {japon
                ? t('El color y el kanji de cada ciudad en las portadas y en el itinerario. Una ciudad que no esté aquí sale con un color automático.')
                : t('El color y el símbolo de cada ciudad en las portadas y en el itinerario. Una ciudad que no esté aquí sale con un color automático.')}
            </p>
            {form.ciudades.map((c, i) => (
              <div key={i} className="ajuste-ciudad">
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
                  <button
                    type="button"
                    className="accion-foto peligro"
                    aria-label={t('Quitar {c}', { c: c.nombre })}
                    onClick={() => cambiar({ ciudades: form.ciudades.filter((_, j) => j !== i) })}
                  >
                    <Icono nombre="papelera" tamano={20} />
                  </button>
                </div>
                <ElegirColor valor={c.color} alCambiar={(color) => cambiarCiudad(i, { color })} etiqueta={t('Color de {c}', { c: c.nombre })} />
              </div>
            ))}
            <SugerirCiudades
              pais={form.pais}
              excluir={form.ciudades.map((c) => c.nombre)}
              alElegir={(nombre) => cambiar({ ciudades: [...form.ciudades, { nombre, kanji: simboloCiudad, color: PALETA[form.ciudades.length % PALETA.length] }] })}
            />
            <button
              type="button"
              className="boton anadir"
              onClick={() => cambiar({ ciudades: [...form.ciudades, { nombre: '', kanji: simboloCiudad, color: PALETA[form.ciudades.length % PALETA.length] }] })}
            >
              <Icono nombre="mas" tamano={18} />{t('Añadir ciudad')}</button>
          </section>

          {error && <p className="error">{error}</p>}
          <button className="boton shu">{t('Guardar')}</button>
          <p className="muy-pequeno secundario centrado" style={{ margin: 0 }}>{t('Los cambios se guardan para los dos móviles.')}</p>

          <AvisosDelMovil />

          <ExportarExcel />

          <button type="button" className="boton peligro" onClick={() => void borrarViaje()}>
            Borrar este viaje
          </button>
        </form>
      </main>
    </>
  );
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
