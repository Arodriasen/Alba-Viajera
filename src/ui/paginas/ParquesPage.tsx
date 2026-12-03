import { useEffect, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import {
  aptitud,
  aptitudGrupo,
  delParque,
  emparejar,
  parque as buscarParque,
  parquesDe,
  resumenGrupo,
  type AptitudGrupo,
  type Atraccion,
  type Medido,
  type EntidadEnVivo,
  type Horario,
  type IdParque,
  type Parque,
  type ParqueEnVivo,
  type TipoAtraccion,
} from '@/domain/parques';
import { fechaCorta, fechaLarga } from '@/domain/viaje';
import { medidos } from '@/domain/viajeros';
import { parqueEnVivo, ultimoGuardado } from '@/infrastructure/parquesEnVivo';

import { useAlba, useConsulta } from '../AlbaViajera';
import { BotonAnadir, Cabecera, Cargando, Portada } from '../componentes/comunes';
import { Deslizable, useBorrarConDeshacer, useMensaje } from '../componentes/gestos';
import { Campo, Opciones } from '../componentes/formulario';
import { Icono } from '../componentes/Icono';
import { enJapon, RelojJapon, useMinuto } from '../componentes/tiempo';
import { t } from '@/domain/i18n';

const aCiudad = (p: Parque) => ({ nombre: p.nombre, kanji: p.kanji, color: p.color });

/** Acceso a los tres parques (desde Hoy y desde cada día de parque). */
export function TarjetasParques() {
  const { config } = useAlba();
  const atracciones = useConsulta(({ viaje }) => viaje.atracciones(), []);
  const personas = medidos(config.viajeros);
  const quien = personas.length === 1 ? personas[0] : undefined;
  return (
    <div className="parques-tarjetas">
      {parquesDe(config).map((p) => {
        const g = atracciones ? resumenGrupo(delParque(atracciones, p.id), personas) : undefined;
        const r = g && { puede: g.todos, abiertas: g.abiertas };
        return (
          <Link key={p.id} to={`/parque/${p.id}`} className="parque-mini" style={{ '--c': p.color } as CSSProperties}>
            <span className="kanji-peq">{p.kanji}</span>
            <span className="negrita">{p.nombre.replace('Universal Studios Japan', 'USJ').replace('Tokyo ', '')}</span>
            <span className="muy-pequeno">
              {!r
                ? t('…')
                : quien
                  ? t('{quien}: {puede} de {abiertas}', { quien: quien.nombre, puede: r.puede, abiertas: r.abiertas })
                  : personas.length > 1
                    ? t('Todos: {puede} de {abiertas}', { puede: r.puede, abiertas: r.abiertas })
                    : t('{puede} de {abiertas}', { puede: r.puede, abiertas: r.abiertas })}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

const ETIQUETA: Record<AptitudGrupo, { texto: (a: Atraccion) => string; clase: string }> = {
  todos: { texto: (a) => (a.alturaMin ? t('≥ {alturaMin} cm ✓', { alturaMin: a.alturaMin }) : t('sin altura')), clase: 'matcha' },
  swap: { texto: (a) => t('≥ {alturaMin} cm · Rider Swap', { alturaMin: a.alturaMin }), clase: 'ocre' },
  nadie: { texto: (a) => t('≥ {alturaMin} cm · nadie llega', { alturaMin: a.alturaMin }), clase: '' },
  cerrada: { texto: () => t('cerrada'), clase: '' },
};

/** 'todos' = lo que podéis todos; 'swap' = alguien no llega; 'todo'; 'p:<id>' = lo que puede esa persona. */
type Filtro = 'todos' | 'swap' | 'todo' | `p:${string}`;

/** Las alturas de quienes cuentan en los parques, con −/+ (o cómo ponerlas si no hay ninguna). */
function TarjetaAlturas({ personas }: { personas: Medido[] }) {
  const { viaje } = useAlba();
  // Con varios, recogida por defecto (solo el resumen) para que no ocupe.
  const [abierta, setAbierta] = useState(false);
  if (!personas.length) {
    return (
      <Link to="/ajustes/viajeros" className="tarjeta enlace fila-tarjeta">
        <span className="texto">
          <span className="negrita">{t('¿Quién puede montar en qué?')}</span>
          <span className="pequeno secundario">{t('Pon la altura de quien viaja (adultos también) en «Quién viaja» y aquí verás lo de cada uno.')}</span>
        </span>
        <Icono nombre="chevron" tamano={20} />
      </Link>
    );
  }
  const varios = personas.length > 1;
  const verFilas = !varios || abierta;
  return (
    <div className="tarjeta">
      {varios ? (
        <button type="button" className="seccion-cabecera boton-plano" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, minWidth: 0 }}>
            <span className="etiqueta">{t('Alturas')}</span>
            {!abierta && <span className="pequeno secundario recorte">{personas.map((x) => `${x.nombre} ${x.altura}`).join(' · ')} cm</span>}
          </span>
          <span className={`flecha giro ${abierta ? 'abierta' : ''}`}>
            <Icono nombre="chevron" tamano={18} />
          </span>
        </button>
      ) : (
        <div className="seccion-cabecera">
          <p className="etiqueta">{t('Altura de {quien}', { quien: personas[0].nombre })}</p>
          <Link to="/ajustes/viajeros" className="muy-pequeno">{t('Quién viaja')}</Link>
        </div>
      )}
      {verFilas && personas.map((p) => (
        <div key={p.id} className="altura-alba" style={{ display: 'flex', padding: '4px 0' }}>
          <span className="negrita" style={{ flex: 1 }}>{personas.length > 1 ? p.nombre : ''}</span>
          <button type="button" className="paso" aria-label={t('Un centímetro menos para {quien}', { quien: p.nombre })} onClick={() => void viaje.guardarAltura(p.id, p.altura - 1)}>
            <Icono nombre="menos" tamano={20} />
          </button>
          <span className="cm">
            {p.altura}
            <small> cm</small>
          </span>
          <button type="button" className="paso" aria-label={t('Un centímetro más para {quien}', { quien: p.nombre })} onClick={() => void viaje.guardarAltura(p.id, p.altura + 1)}>
            <Icono nombre="mas" tamano={20} />
          </button>
        </div>
      ))}
      {verFilas && (
        <p className="muy-pequeno secundario" style={{ margin: 0 }}>
          {t('En el parque manda el medidor de cada atracción.')}
          {varios && (
            <>
              {' '}
              <Link to="/ajustes/viajeros">{t('Quién viaja')}</Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}

export function ParquePage() {
  const { id = 'tdl' } = useParams();
  const { config } = useAlba();
  const p = buscarParque(id, config) ?? parquesDe(config)[0];
  const [elegido, setFiltro] = useState<Filtro>();
  const atracciones = useConsulta(({ viaje: v }) => v.atracciones(), []);
  const personas = medidos(config.viajeros);
  // Por defecto, lo que puede la persona más baja (lo que podéis hacer todos juntos con ella); con una sola, lo suyo.
  const masBaja = personas.reduce<Medido | undefined>((m, x) => (!m || x.altura < m.altura ? x : m), undefined);
  const filtro: Filtro = elegido ?? (personas.length > 1 && masBaja ? `p:${masBaja.id}` : 'todos');
  const quien = personas.length === 1 ? personas[0] : undefined;
  const vivo = useParqueEnVivo(p.id, p.fecha);
  if (!atracciones) return <Cargando />;
  const enVivo = (a: Atraccion) => (vivo.datos && a.tipo !== 'zona' ? emparejar(a.nombre, vivo.datos.entidades) : undefined);
  const abiertoAhora = !!vivo.datos?.hoy && Date.now() >= vivo.datos.hoy.abre.getTime() && Date.now() < vivo.datos.hoy.cierra.getTime();

  const todas = delParque(atracciones, p.id);
  const r = resumenGrupo(todas, personas);
  // Si se quitó a la persona del filtro, se vuelve a «todos».
  const deFiltro = filtro.startsWith('p:') ? personas.find((x) => `p:${x.id}` === filtro) : undefined;
  const filtroVale: Filtro = filtro.startsWith('p:') && !deFiltro ? 'todos' : filtro;
  const visibles = todas.filter((a) => {
    if (filtroVale === 'todo') return true;
    if (deFiltro) return !a.cerrada && aptitud(a, deFiltro.altura) === 'puede';
    const g = aptitudGrupo(a, personas).grupo;
    return filtroVale === 'todos' ? g === 'todos' : g === 'swap' || g === 'nadie';
  });
  const imprescindibles = visibles.filter((a) => a.imprescindible);
  const resto = visibles.filter((a) => !a.imprescindible);
  const zonas = [...new Set(resto.map((a) => a.zona ?? t('Otras')))];

  return (
    <>
      <Cabecera titulo={p.nombre} atras />
      <main className="contenido" style={{ '--c': p.color } as CSSProperties}>
        <Portada ciudad={aCiudad(p)}>
          <p className="etiqueta">{fechaLarga(p.fecha)}</p>
          <p className="titulo-dia">{p.nombre}</p>
          <div className="pastillas">
            <span className="pastilla blanca">
              {quien
                ? t('{quien} puede en {puede} de {abiertas}', { quien: quien.nombre, puede: r.todos, abiertas: r.abiertas })
                : personas.length > 1
                  ? t('Todos podéis en {puede} de {abiertas}', { puede: r.todos, abiertas: r.abiertas })
                  : t('Se puede en {puede} de {abiertas}', { puede: r.todos, abiertas: r.abiertas })}
            </span>
            {personas.length > 1 &&
              personas.map((x) => (
                <span key={x.id} className="pastilla">
                  {x.nombre} {r.porPersona[x.id]}
                </span>
              ))}
            {r.hechas > 0 && <span className="pastilla">{r.hechas} hechas</span>}
          </div>
        </Portada>

        <TarjetaAlturas personas={personas} />

        <EnDirecto parque={p} vivo={vivo} />

        <div className="aviso ai">
          <span>
            <span className="negrita">{t('Al entrar:')}</span> {p.primero}
          </span>
        </div>

        <Opciones<Filtro>
          valor={filtroVale}
          alCambiar={setFiltro}
          opciones={[
            { valor: 'todos', texto: quien ? t('Para {quien}', { quien: quien.nombre }) : personas.length > 1 ? t('Podéis todos') : t('Se puede') },
            ...(personas.length ? [{ valor: 'swap' as Filtro, texto: t('Rider Swap') }] : []),
            { valor: 'todo', texto: t('Todo') },
            ...(personas.length > 1 ? personas.map((x) => ({ valor: `p:${x.id}` as Filtro, texto: t('Solo {nombre}', { nombre: x.nombre }) })) : []),
          ]}
        />

        {visibles.length === 0 && <p className="vacio">{t('Nada en esta lista.')}</p>}
        {imprescindibles.length > 0 && <Grupo titulo={t('Imprescindibles')} atracciones={imprescindibles} personas={personas} enVivo={enVivo} abierto={abiertoAhora} />}
        {zonas.map((z) => (
          <Grupo key={z} titulo={z} atracciones={resto.filter((a) => (a.zona ?? t('Otras')) === z)} personas={personas} enVivo={enVivo} abierto={abiertoAhora} />
        ))}
        <BotonAnadir to={`/atraccion/nueva?parque=${p.id}`} texto={t('Añadir atracción o show')} />
        <p className="muy-pequeno secundario centrado" style={{ margin: 0 }}>
          <Link to="/ajustes/japon">{t('Cambiar la fecha del parque y el consejo de «Al entrar»')}</Link>
        </p>
      </main>
    </>
  );
}

interface PropsVivo {
  enVivo: (a: Atraccion) => EntidadEnVivo | undefined;
  abierto: boolean;
}

function Grupo({ titulo, atracciones, personas, enVivo, abierto }: { titulo: string; atracciones: Atraccion[]; personas: Medido[] } & PropsVivo) {
  return (
    <section className="seccion">
      <p className="etiqueta">{titulo}</p>
      <div className="lista">
        {atracciones.map((a) => (
          <FilaAtraccion key={a.id} a={a} personas={personas} vivo={enVivo(a)} abierto={abierto} />
        ))}
      </div>
    </section>
  );
}

interface EstadoVivo {
  datos?: ParqueEnVivo;
  error?: string;
}

/** Refresca cada minuto mientras la pantalla está a la vista. Sin conexión, enseña el último dato guardado. */
function useParqueEnVivo(id: IdParque, fecha: string): EstadoVivo {
  const [estado, setEstado] = useState<EstadoVivo>(() => ({ datos: ultimoGuardado(id) }));
  useEffect(() => {
    let vigente = true;
    setEstado({ datos: ultimoGuardado(id) });
    const cargar = () => {
      if (document.visibilityState !== 'visible') return;
      parqueEnVivo(id, fecha).then(
        (datos) => vigente && setEstado({ datos }),
        (e) => vigente && setEstado((s) => ({ ...s, error: navigator.onLine ? String(e instanceof Error ? e.message : e) : 'sin conexión' })),
      );
    };
    cargar();
    const intervalo = setInterval(cargar, 60_000);
    document.addEventListener('visibilitychange', cargar);
    return () => {
      vigente = false;
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', cargar);
    };
  }, [id, fecha]);
  return estado;
}

const rango = (h: Horario) => `${enJapon(h.abre)} – ${enJapon(h.cierra)}`;

function EnDirecto({ parque: p, vivo }: { parque: Parque; vivo: EstadoVivo }) {
  const ahora = useMinuto();
  const d = vivo.datos;
  if (!d) {
    return (
      <div className="tarjeta en-directo">
        <p className="etiqueta">{t('En directo')}</p>
        <p className="pequeno secundario" style={{ margin: 0 }}>{vivo.error ? t('No se ha podido consultar ({error}).', { error: vivo.error }) : t('Consultando…')}</p>
      </div>
    );
  }
  const abierto = d.hoy && ahora >= d.hoy.abre && ahora < d.hoy.cierra;
  const obras = d.entidades.filter((e) => e.estado === 'obras');
  const minutos = Math.floor((ahora.getTime() - d.actualizado.getTime()) / 60_000);
  const hace = minutos < 1 ? t('ahora mismo') : minutos < 60 ? t('hace {minutos} min', { minutos }) : minutos < 48 * 60 ? t('hace {horas} h', { horas: Math.floor(minutos / 60) }) : t('hace {minutos} días', { minutos: Math.floor(minutos / 1440) });
  return (
    <div className="tarjeta en-directo">
      <div className="seccion-cabecera">
        <p className="etiqueta">
          <span className={`punto-vivo ${abierto ? 'on' : ''}`} />{t('En directo')}</p>
        <RelojJapon texto={t('Japón')} />
      </div>
      <div className="dato-vivo">
        <span className="secundario">{t('Nuestro día ({fecha})', { fecha: fechaCorta(p.fecha) })}</span>
        <span className="negrita">{d.diaVisita ? rango(d.diaVisita) : t('horario aún sin publicar')}</span>
      </div>
      <div className="dato-vivo">
        <span className="secundario">{t('Hoy en Japón')}</span>
        <span className="negrita">
          {!d.hoy ? t('cerrado') : abierto ? t('abierto hasta las {cierra}', { cierra: enJapon(d.hoy.cierra) }) : ahora < d.hoy.abre ? t('abre a las {abre}', { abre: enJapon(d.hoy.abre) }) : t('cerrado ({horario})', { horario: rango(d.hoy) })}
        </span>
      </div>
      {obras.length > 0 && (
        <div className="dato-vivo">
          <span className="secundario">{t('En obras ahora')}</span>
          <span className="negrita" style={{ textAlign: 'right' }}>{obras.map((o) => o.nombre).join(', ')}</span>
        </div>
      )}
      {vivo.error ? (
        <p className="muy-pequeno" style={{ margin: 0, color: 'var(--ocre)' }}>
          {t('{motivo}: dato guardado {hace}.', { motivo: vivo.error === 'sin conexión' ? t('Sin conexión') : t('No se ha podido actualizar'), hace })}
        </p>
      ) : d.fuente === 'queue-times' ? (
        <p className="muy-pequeno secundario" style={{ margin: 0 }}>
          {t('Esperas de respaldo · {hace}', { hace })} ·{' '}
          <a href="https://queue-times.com/" target="_blank" rel="noopener noreferrer">Powered by Queue-Times.com</a>
        </p>
      ) : (
        <p className="muy-pequeno secundario" style={{ margin: 0 }}>{t('Datos de las apps oficiales vía ThemeParks.wiki · {hace}', { hace })}</p>
      )}
    </div>
  );
}

const TIPO: Record<TipoAtraccion, string> = { atraccion: '', show: 'show', zona: 'zona' };

/** Lo que dice el directo de una atracción: espera, funciones, parada, en obras… */
function EtiquetaVivo({ v, abierto }: { v: EntidadEnVivo; abierto: boolean }) {
  if (v.estado === 'obras') return <span className="pastilla shu">{t('en obras')}</span>;
  if (v.estado === 'parada') return <span className="pastilla ocre">{t('parada ahora')}</span>;
  if (v.funciones.length) return <span className="pastilla ai">{v.funciones.slice(0, 3).map(enJapon).join(' · ')}</span>;
  if (v.estado === 'abierta' && v.espera !== undefined) return <span className="pastilla ai">espera {v.espera} min</span>;
  if (v.estado === 'abierta') return <span className="pastilla ai">{t('abierta')}</span>;
  if (abierto) return <span className="pastilla">{t('cerrada ahora')}</span>;
  return null;
}

function FilaAtraccion({ a, personas, vivo, abierto }: { a: Atraccion; personas: Medido[]; vivo?: EntidadEnVivo; abierto: boolean }) {
  const { viaje } = useAlba();
  const g = aptitudGrupo(a, personas);
  const ap = g.grupo;
  const e = ETIQUETA[ap];
  // Con varios, quién no llega (lo importante para organizarse con el Rider Swap).
  const quienNo = personas.length > 1 && ap === 'swap' ? t('No llega: {quien}', { quien: g.noLlegan.map((x) => x.nombre).join(', ') }) : undefined;
  const mostrar = useMensaje();
  const borrarConDeshacer = useBorrarConDeshacer();
  const marcar = () => {
    void viaje.guardarAtraccion({ ...a, hecha: !a.hecha });
    mostrar({ texto: a.hecha ? t('Desmarcada') : t('Hecha ✓'), deshacer: () => viaje.guardarAtraccion(a) });
  };
  return (
    <Deslizable
      derecha={ap === 'cerrada' ? undefined : { texto: a.hecha ? t('Desmarcar') : t('Hecha'), icono: 'check', tono: 'verde', accion: marcar }}
      izquierda={{ texto: t('Borrar'), icono: 'papelera', tono: 'rojo', accion: () => void borrarConDeshacer(`«${a.nombre}»`, () => viaje.borrarAtraccion(a.id), () => viaje.guardarAtraccion(a)) }}
    >
    <div className="fila" style={ap === 'cerrada' ? { opacity: 0.5 } : undefined}>
      <button
        className={`check ${a.hecha ? 'hecho' : ''}`}
        aria-label={a.hecha ? t('Marcar como no hecha') : t('Marcar como hecha')}
        disabled={ap === 'cerrada'}
        onClick={() => void viaje.guardarAtraccion({ ...a, hecha: !a.hecha })}
      >
        <Icono nombre="check" tamano={16} />
      </button>
      <Link to={`/atraccion/${a.id}`} className="texto" style={{ color: 'inherit', textDecoration: 'none' }}>
        <span className="negrita">
          {a.nombre}
          {a.unica && <span title={t('Solo existe en este parque')}> ★</span>}
        </span>
        {(a.notas || TIPO[a.tipo] || quienNo) && (
          <span className="pequeno secundario">{[quienNo, TIPO[a.tipo], a.notas].filter(Boolean).join(' · ')}</span>
        )}
      </Link>
      <span className="etiquetas-fila">
        <span className={`pastilla ${e.clase}`}>{e.texto(a)}</span>
        {vivo && <EtiquetaVivo v={vivo} abierto={abierto} />}
      </span>
    </div>
    </Deslizable>
  );
}

interface Form {
  nombre: string;
  zona: string;
  tipo: TipoAtraccion;
  alturaMin: string;
  cerrada: boolean;
  imprescindible: boolean;
  unica: boolean;
  notas: string;
}

export function EditarAtraccionPage() {
  const { id } = useParams();
  const [busqueda] = useSearchParams();
  const nueva = !id || id === 'nueva';
  const { viaje } = useAlba();
  const navegar = useNavigate();
  const mostrar = useMensaje();
  const borrarConDeshacer = useBorrarConDeshacer();
  const cargado = useConsulta(async ({ viaje: v }) => ({ a: nueva ? undefined : await v.atraccion(id!), todas: await v.atracciones() }), [id]);
  const [form, setForm] = useState<Form>();

  useEffect(() => {
    if (form || !cargado) return;
    const a = cargado.a;
    setForm({
      nombre: a?.nombre ?? '',
      zona: a?.zona ?? '',
      tipo: a?.tipo ?? 'atraccion',
      alturaMin: a?.alturaMin ? String(a.alturaMin) : '',
      cerrada: a?.cerrada ?? false,
      imprescindible: a?.imprescindible ?? false,
      unica: a?.unica ?? false,
      notas: a?.notas ?? '',
    });
  }, [cargado, form]);

  if (!form || !cargado) return <Cargando />;
  if (!nueva && !cargado.a) {
    return (
      <>
        <Cabecera titulo={t('Atracción')} atras />
        <p className="vacio">{t('Ya no existe.')}</p>
      </>
    );
  }
  const idParque = (cargado.a?.parque ?? busqueda.get('parque') ?? 'tdl') as IdParque;
  const cambiar = (c: Partial<Form>) => setForm({ ...form, ...c });
  const casilla = (campo: 'cerrada' | 'imprescindible' | 'unica', texto: string) => (
    <label className="interruptor">
      <span>{texto}</span>
      <input type="checkbox" checked={form[campo]} onChange={(e) => cambiar({ [campo]: e.target.checked })} />
    </label>
  );

  return (
    <>
      <Cabecera titulo={nueva ? t('Nueva atracción') : t('Editar atracción')} atras />
      <main className="contenido">
        <form
          className="formulario"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!form.nombre.trim()) return;
            const altura = parseInt(form.alturaMin, 10);
            const delParque = cargado.todas.filter((x) => x.parque === idParque);
            await viaje.guardarAtraccion({
              id: cargado.a?.id ?? crypto.randomUUID(),
              parque: idParque,
              nombre: form.nombre,
              zona: form.zona,
              tipo: form.tipo,
              alturaMin: altura >= 50 && altura <= 200 ? altura : undefined,
              cerrada: form.cerrada,
              imprescindible: form.imprescindible,
              unica: form.unica,
              notas: form.notas,
              hecha: cargado.a?.hecha ?? false,
              orden: cargado.a?.orden ?? Math.max(0, ...delParque.map((x) => x.orden)) + 1,
            });
            mostrar({ texto: t('Guardado ✓') });
            navegar(-1);
          }}
        >
          <Campo etiqueta={t('Nombre')}>
            <input className="entrada" required value={form.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
          </Campo>
          <div className="campo">
            <span>{t('Tipo')}</span>
            <Opciones
              valor={form.tipo}
              alCambiar={(tipo) => cambiar({ tipo })}
              opciones={[
                { valor: 'atraccion', texto: t('Atracción') },
                { valor: 'show', texto: t('Show') },
                { valor: 'zona', texto: t('Zona') },
              ]}
            />
          </div>
          <div className="dos-columnas">
            <Campo etiqueta={t('Zona')}>
              <input className="entrada" value={form.zona} onChange={(e) => cambiar({ zona: e.target.value })} />
            </Campo>
            <Campo etiqueta={t('Altura mínima')} ayuda={t('En cm. Vacío = sin altura.')}>
              <input className="entrada" inputMode="numeric" value={form.alturaMin} onChange={(e) => cambiar({ alturaMin: e.target.value.replace(/\D/g, '') })} />
            </Campo>
          </div>
          <div className="tarjeta" style={{ gap: 14 }}>
            {casilla('imprescindible', t('Imprescindible'))}
            {casilla('unica', t('Solo existe en este parque ★'))}
            {casilla('cerrada', t('Cerrada en nuestras fechas'))}
          </div>
          <Campo etiqueta={t('Notas')}>
            <textarea className="entrada" rows={3} value={form.notas} onChange={(e) => cambiar({ notas: e.target.value })} />
          </Campo>
          <button className="boton shu">{t('Guardar')}</button>
          {!nueva && (
            <button
              type="button"
              className="boton peligro"
              onClick={async () => {
                const a = cargado.a!;
                await borrarConDeshacer(`«${a.nombre}»`, () => viaje.borrarAtraccion(a.id), () => viaje.guardarAtraccion(a));
                navegar(-1);
              }}
            >
              Borrar
            </button>
          )}
        </form>
      </main>
    </>
  );
}
