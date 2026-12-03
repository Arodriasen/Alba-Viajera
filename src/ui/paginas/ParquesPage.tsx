import { useEffect, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import {
  aptitud,
  delParque,
  emparejar,
  parque as buscarParque,
  parquesDe,
  resumen,
  type Aptitud,
  type Atraccion,
  type EntidadEnVivo,
  type Horario,
  type IdParque,
  type Parque,
  type ParqueEnVivo,
  type TipoAtraccion,
} from '@/domain/parques';
import { fechaCorta, fechaLarga } from '@/domain/viaje';
import { viajeroDeParques } from '@/domain/viajeros';
import { parqueEnVivo, ultimoGuardado } from '@/infrastructure/parquesEnVivo';

import { useAlba, useConsulta } from '../AlbaViajera';
import { BotonAnadir, Cabecera, Cargando, Portada } from '../componentes/comunes';
import { Campo, confirmarBorrado, Opciones } from '../componentes/formulario';
import { Icono } from '../componentes/Icono';
import { enJapon, RelojJapon, useMinuto } from '../componentes/tiempo';
import { t } from '@/domain/i18n';

const aCiudad = (p: Parque) => ({ nombre: p.nombre, kanji: p.kanji, color: p.color });

/** Acceso a los tres parques (desde Hoy y desde cada día de parque). */
export function TarjetasParques() {
  const { config } = useAlba();
  const atracciones = useConsulta(({ viaje }) => viaje.atracciones(), []);
  const quien = viajeroDeParques(config.viajeros);
  return (
    <div className="parques-tarjetas">
      {parquesDe(config).map((p) => {
        const r = atracciones ? resumen(delParque(atracciones, p.id), quien?.altura) : undefined;
        return (
          <Link key={p.id} to={`/parque/${p.id}`} className="parque-mini" style={{ '--c': p.color } as CSSProperties}>
            <span className="kanji-peq">{p.kanji}</span>
            <span className="negrita">{p.nombre.replace('Universal Studios Japan', 'USJ').replace('Tokyo ', '')}</span>
            <span className="muy-pequeno">{r ? (quien ? t('{quien}: {puede} de {abiertas}', { quien: quien.nombre, puede: r.puede, abiertas: r.abiertas }) : t('{puede} de {abiertas}', { puede: r.puede, abiertas: r.abiertas })) : t('…')}</span>
          </Link>
        );
      })}
    </div>
  );
}

const ETIQUETA: Record<Aptitud, { texto: (a: Atraccion) => string; clase: string }> = {
  puede: { texto: (a) => (a.alturaMin ? t('≥ {alturaMin} cm ✓', { alturaMin: a.alturaMin }) : t('sin altura')), clase: 'matcha' },
  swap: { texto: (a) => t('≥ {alturaMin} cm · Rider Swap', { alturaMin: a.alturaMin }), clase: 'ocre' },
  cerrada: { texto: () => t('cerrada'), clase: '' },
};

type Filtro = 'alba' | 'swap' | 'todo';

export function ParquePage() {
  const { id = 'tdl' } = useParams();
  const { viaje, config } = useAlba();
  const p = buscarParque(id, config) ?? parquesDe(config)[0];
  const [filtro, setFiltro] = useState<Filtro>('alba');
  const atracciones = useConsulta(({ viaje: v }) => v.atracciones(), []);
  const quien = viajeroDeParques(config.viajeros);
  const vivo = useParqueEnVivo(p.id, p.fecha);
  if (!atracciones) return <Cargando />;
  const enVivo = (a: Atraccion) => (vivo.datos && a.tipo !== 'zona' ? emparejar(a.nombre, vivo.datos.entidades) : undefined);
  const abiertoAhora = !!vivo.datos?.hoy && Date.now() >= vivo.datos.hoy.abre.getTime() && Date.now() < vivo.datos.hoy.cierra.getTime();

  const todas = delParque(atracciones, p.id);
  const altura = quien?.altura;
  const r = resumen(todas, altura);
  const visibles = todas.filter((a) => {
    const ap = aptitud(a, altura);
    return filtro === 'todo' || (filtro === 'alba' ? ap === 'puede' : ap === 'swap');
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
            <span className="pastilla blanca">{quien ? t('{quien} puede en {puede} de {abiertas}', { quien: quien.nombre, puede: r.puede, abiertas: r.abiertas }) : t('Se puede en {puede} de {abiertas}', { puede: r.puede, abiertas: r.abiertas })}</span>
            {r.hechas > 0 && <span className="pastilla">{r.hechas} hechas</span>}
          </div>
        </Portada>

        {quien && altura !== undefined && (
        <div className="tarjeta altura-alba">
          <div style={{ flex: 1 }}>
            <p className="etiqueta">{t('Altura de {quien}', { quien: quien.nombre })}</p>
            <p className="muy-pequeno secundario" style={{ margin: '2px 0 0' }}>{t('En el parque manda el medidor de cada atracción.')}</p>
          </div>
          <button className="paso" aria-label={t('Un centímetro menos')} onClick={() => void viaje.guardarAltura(quien.id, altura - 1)}>
            <Icono nombre="menos" tamano={20} />
          </button>
          <span className="cm">
            {altura}
            <small> cm</small>
          </span>
          <button className="paso" aria-label={t('Un centímetro más')} onClick={() => void viaje.guardarAltura(quien.id, altura + 1)}>
            <Icono nombre="mas" tamano={20} />
          </button>
        </div>
        )}

        <EnDirecto parque={p} vivo={vivo} />

        <div className="aviso ai">
          <span>
            <span className="negrita">{t('Al entrar:')}</span> {p.primero}
          </span>
        </div>

        <Opciones<Filtro>
          valor={filtro}
          alCambiar={setFiltro}
          opciones={[
            { valor: 'alba', texto: quien ? t('Para {quien}', { quien: quien.nombre }) : t('Se puede') },
            { valor: 'swap', texto: t('Rider Swap') },
            { valor: 'todo', texto: t('Todo') },
          ]}
        />

        {visibles.length === 0 && <p className="vacio">{t('Nada en esta lista.')}</p>}
        {imprescindibles.length > 0 && <Grupo titulo={t('Imprescindibles')} atracciones={imprescindibles} altura={altura} enVivo={enVivo} abierto={abiertoAhora} />}
        {zonas.map((z) => (
          <Grupo key={z} titulo={z} atracciones={resto.filter((a) => (a.zona ?? t('Otras')) === z)} altura={altura} enVivo={enVivo} abierto={abiertoAhora} />
        ))}
        <BotonAnadir to={`/atraccion/nueva?parque=${p.id}`} texto={t('Añadir atracción o show')} />
        <p className="muy-pequeno secundario centrado" style={{ margin: 0 }}>{t('La fecha del parque y el consejo de «Al entrar» se cambian en Ajustes del viaje.')}</p>
      </main>
    </>
  );
}

interface PropsVivo {
  enVivo: (a: Atraccion) => EntidadEnVivo | undefined;
  abierto: boolean;
}

function Grupo({ titulo, atracciones, altura, enVivo, abierto }: { titulo: string; atracciones: Atraccion[]; altura: number | undefined } & PropsVivo) {
  return (
    <section className="seccion">
      <p className="etiqueta">{titulo}</p>
      <div className="lista">
        {atracciones.map((a) => (
          <FilaAtraccion key={a.id} a={a} altura={altura} vivo={enVivo(a)} abierto={abierto} />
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

function FilaAtraccion({ a, altura, vivo, abierto }: { a: Atraccion; altura: number | undefined; vivo?: EntidadEnVivo; abierto: boolean }) {
  const { viaje } = useAlba();
  const ap = aptitud(a, altura);
  const e = ETIQUETA[ap];
  return (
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
        {(a.notas || TIPO[a.tipo]) && (
          <span className="pequeno secundario">{[TIPO[a.tipo], a.notas].filter(Boolean).join(' · ')}</span>
        )}
      </Link>
      <span className="etiquetas-fila">
        <span className={`pastilla ${e.clase}`}>{e.texto(a)}</span>
        {vivo && <EtiquetaVivo v={vivo} abierto={abierto} />}
      </span>
    </div>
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
                if (!confirmarBorrado(`«${form.nombre}»`)) return;
                await viaje.borrarAtraccion(cargado.a!.id);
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
