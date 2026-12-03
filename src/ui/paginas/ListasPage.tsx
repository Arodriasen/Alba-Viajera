import { Fragment, useEffect, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { tiene } from '@/domain/config';
import { aEuros, euros, simboloMoneda } from '@/domain/gastos';
import {
  archivosDe,
  BASES_LISTA,
  CAMPO_CIUDAD,
  CAMPO_PRECIO,
  CAMPO_TIENDA,
  fechaDe,
  ICONOS_LISTA,
  listaDesdeBase,
  NOMBRE_TIPO,
  nuevoCampo,
  ordenarElementos,
  precioPropuesto,
  rangoPrecio,
  resumenElemento,
  resumirLista,
  tienePrecio,
  tiposParaAnadir,
  type CampoLista,
  type Elemento,
  type Lista,
  type TipoCampo,
  type ValorCampo,
} from '@/domain/listas';
import { t, tn } from '@/domain/i18n';

import { useAlba, useConsulta } from '../AlbaViajera';
import { PALETA } from '../ciudades';
import { BotonArchivo, CampoArchivo } from '../componentes/Archivo';
import { CampoCiudad, useGuardarCiudad } from '../componentes/CampoCiudad';
import { CampoFecha } from '../componentes/CampoFecha';
import { BotonAnadir, Cabecera, Cargando } from '../componentes/comunes';
import { Deslizable, useBorrarConDeshacer, useMensaje } from '../componentes/gestos';
import { Campo, Opciones, useGuardadoSolo } from '../componentes/formulario';
import { Icono } from '../componentes/Icono';
import { useCambio } from './GastosPage';

export { rangoPrecio };

const numero = (t: string) => {
  const n = Number(t.replace(/\./g, '').replace(',', '.'));
  return t.trim() && Number.isFinite(n) && n >= 0 ? n : undefined;
};
const texto = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','));

/** Una fila de un elemento: casilla (si la lista la lleva), nombre, lo principal de sus campos y su archivo. */
export function FilaElemento({ e, lista, sin = [], conLista = false }: { e: Elemento; lista: Lista; sin?: string[]; conLista?: boolean }) {
  const { viaje, config, fotos } = useAlba();
  const mostrar = useMensaje();
  const borrarConDeshacer = useBorrarConDeshacer();
  const detalle = resumenElemento(e, lista, config.moneda, sin);
  const archivo = archivosDe(e, lista)[0];
  const marcar = () => {
    void viaje.guardarElemento({ ...e, hecho: !e.hecho });
    mostrar({ texto: e.hecho ? t('Desmarcado') : t('Hecho ✓'), deshacer: () => viaje.guardarElemento(e) });
  };
  const borrar = () =>
    void borrarConDeshacer(
      `«${e.nombre}»`,
      () => viaje.borrarElemento(e.id),
      () => viaje.guardarElemento(e),
      async () => {
        for (const n of archivosDe(e, lista)) await fotos.olvidar(n);
      },
      archivosDe(e, lista).length,
    );
  return (
    <Deslizable
      derecha={lista.conHecho ? { texto: e.hecho ? t('Desmarcar') : t('Hecho'), icono: 'check', tono: 'verde', accion: marcar } : undefined}
      izquierda={{ texto: t('Borrar'), icono: 'papelera', tono: 'rojo', accion: borrar }}
    >
    <div className={`fila elemento ${lista.conHecho && e.hecho ? 'hecho' : ''}`}>
      {lista.conHecho ? (
        <button
          type="button"
          className={`check ${e.hecho ? 'hecho' : ''}`}
          role="checkbox"
          aria-checked={e.hecho}
          aria-label={e.hecho ? t('Desmarcar {e}', { e: e.nombre }) : t('Marcar {e}', { e: e.nombre })}
          onClick={() => void viaje.guardarElemento({ ...e, hecho: !e.hecho })}
        >
          {e.hecho && <Icono nombre="check" tamano={16} />}
        </button>
      ) : (
        <span className="icono-redondo" style={{ background: lista.color, color: '#fff', width: 30, height: 30 }}>
          <Icono nombre={lista.icono} tamano={16} />
        </span>
      )}
      <Link to={`/elemento/${e.id}`} className="texto" style={{ color: 'inherit', textDecoration: 'none' }}>
        <span className="negrita recorte">{e.nombre}</span>
        {(detalle || conLista) && <span className="muy-pequeno secundario">{[conLista ? lista.nombre : undefined, detalle].filter(Boolean).join(' · ')}</span>}
        {e.gasto && <span className="muy-pequeno secundario">{t('Apuntado en el presupuesto')}</span>}
      </Link>
      {archivo && <BotonArchivo nombre={archivo} titulo={e.nombre} />}
      <Link to={`/elemento/${e.id}`} className="flecha" aria-label={t('Editar {e}', { e: e.nombre })}>
        <Icono nombre="chevron" tamano={18} />
      </Link>
    </div>
    </Deslizable>
  );
}

/** Una lista propia del viaje: pendientes arriba, hechos abajo, filtro por ciudad y lo que costaría lo pendiente. */
export function ListaPage() {
  const { id = '' } = useParams();
  const { config, fotos } = useAlba();
  const lista = config.listas.find((l) => l.id === id);
  const elementos = useConsulta(({ viaje: v }) => v.elementos(id), [id]);
  const cambio = useCambio(config.moneda);
  const [ciudad, setCiudad] = useState<string>();
  const [verHechos, setVerHechos] = useState(false);
  // Los archivos (QR, tarjetas de embarque…), guardados en el móvil para verlos sin conexión.
  useEffect(() => {
    if (lista && elementos) void fotos.precargar(elementos.flatMap((e) => archivosDe(e, lista)));
  }, [lista, elementos, fotos]);
  if (!elementos) return <Cargando />;
  if (!lista) {
    return (
      <>
        <Cabecera titulo={t('Lista')} atras="/mas" />
        <p className="vacio">{t('Esta lista ya no existe.')}</p>
      </>
    );
  }

  const conCiudad = lista.campos.some((c) => c.id === CAMPO_CIUDAD);
  const ciudades = conCiudad ? [...new Set(elementos.map((e) => e.ciudad).filter((c): c is string => !!c))] : [];
  const visibles = ordenarElementos(
    elementos.filter((e) => !ciudad || e.ciudad === ciudad),
    lista,
  );
  const pendientes = lista.conHecho ? visibles.filter((e) => !e.hecho) : visibles;
  const hechos = lista.conHecho ? visibles.filter((e) => e.hecho) : [];
  const r = resumirLista(visibles, config.moneda, lista);
  const rangos = Object.entries(r.pendientePorMoneda);
  const enEuros = rangos.reduce(
    (s, [m, [a, b]]) => {
      const porEuro = m === 'EUR' ? 1 : m === config.moneda ? cambio?.porEuro : undefined;
      return porEuro ? [s[0] + aEuros(a, m, porEuro), s[1] + aEuros(b, m, porEuro)] : s;
    },
    [0, 0],
  );
  const fila = (e: Elemento) => <FilaElemento key={e.id} e={e} lista={lista} sin={ciudad ? [CAMPO_CIUDAD] : []} />;

  return (
    <>
      <Cabecera titulo={lista.nombre} atras="/mas">
        <Link to={`/lista/${lista.id}/campos`} className="accion" aria-label={t('Campos del apartado')}>
          <Icono nombre="ajustes" />
        </Link>
      </Cabecera>
      <main className="contenido">
        {rangos.length > 0 && (
          <div className="resumen-gastos" style={{ '--c': lista.color, background: lista.color } as CSSProperties}>
            <p className="etiqueta">{lista.conHecho ? t('Lo pendiente costaría') : t('En total')}</p>
            {rangos.map(([m, [a, b]]) => (
              <p key={m} className="total" style={{ fontSize: 26 }}>
                {rangoPrecio(a, b, m)}
              </p>
            ))}
            <div className="resumen-pie">
              <span>
                {lista.conHecho
                  ? t('{pendientes} por hacer · {hechos} hechos', { pendientes: pendientes.length, hechos: hechos.length })
                  : tn(visibles.length, '{n} elemento', '{n} elementos')}
              </span>
              {enEuros[1] > 0 && <span>≈ {enEuros[0] === enEuros[1] ? euros(enEuros[0]) : `${euros(enEuros[0])} – ${euros(enEuros[1])}`}</span>}
            </div>
          </div>
        )}

        {ciudades.length > 0 && (
          <div className="opciones" role="radiogroup" aria-label={t('Filtrar por ciudad')}>
            <button type="button" role="radio" aria-checked={!ciudad} className={`opcion ${!ciudad ? 'activa' : ''}`} onClick={() => setCiudad(undefined)}>
              {t('Todas')}
            </button>
            {ciudades.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={ciudad === c} className={`opcion ${ciudad === c ? 'activa' : ''}`} onClick={() => setCiudad(c)}>
                {c}
              </button>
            ))}
          </div>
        )}

        {pendientes.length > 0 ? (
          <div className="lista">{pendientes.map(fila)}</div>
        ) : (
          <p className="vacio">{hechos.length ? t('¡Todo hecho!') : t('Aún no hay nada.')}</p>
        )}
        <BotonAnadir to={`/lista/${lista.id}/nuevo${ciudad ? `?ciudad=${encodeURIComponent(ciudad)}` : ''}`} texto={t('Añadir')} />

        {hechos.length > 0 && (
          <section className="seccion">
            <button type="button" className="seccion-cabecera boton-plano" aria-expanded={verHechos} onClick={() => setVerHechos(!verHechos)}>
              <span className="etiqueta">{t('Hechos ({hechos})', { hechos: hechos.length })}</span>
              <span className={`flecha giro ${verHechos ? 'abierta' : ''}`}>
                <Icono nombre="chevron" tamano={18} />
              </span>
            </button>
            {verHechos && <div className="lista">{hechos.map(fila)}</div>}
          </section>
        )}
      </main>
    </>
  );
}

/** Lo que se escribe en el formulario de un elemento (textos tal cual; se convierten al guardar). */
interface FormElemento {
  nombre: string;
  notas: string;
  precioMin: string;
  precioMax: string;
  moneda: string;
  tienda: string;
  ciudad: string;
  hecho: boolean;
  /** Campos propios: texto, número (como texto), sí/no… */
  campos: Record<string, string | boolean>;
  /** Moneda de cada campo de precio. */
  monedas: Record<string, string>;
  /** Archivos elegidos ahora (null = quitado). */
  archivos: Record<string, Blob | null>;
}

function aFormulario(v: ValorCampo | undefined, c: CampoLista): string | boolean {
  if (c.tipo === 'siNo') return v === true;
  if (c.tipo === 'precio') return v && typeof v === 'object' ? texto(v.importe) : '';
  if (c.tipo === 'numero') return typeof v === 'number' ? texto(v) : '';
  return typeof v === 'string' ? v : '';
}

export function EditarElementoPage() {
  const { id, lista: listaParam } = useParams();
  const [busqueda] = useSearchParams();
  const nuevo = !id;
  const { viaje, config, fotos } = useAlba();
  const navegar = useNavigate();
  const mostrar = useMensaje();
  const borrarConDeshacer = useBorrarConDeshacer();
  const guardarCiudad = useGuardarCiudad();
  const cargado = useConsulta(async ({ viaje: v }) => ({ e: nuevo ? undefined : await v.elemento(id!), todos: await v.elementos() }), [id]);
  const [form, setForm] = useState<FormElemento>();
  const [error, setError] = useState<string>();
  const [guardando, setGuardando] = useState(false);

  const listaId = cargado?.e?.lista ?? listaParam ?? '';
  const lista = config.listas.find((l) => l.id === listaId);

  useEffect(() => {
    if (form || !cargado || !lista) return;
    const e = cargado.e;
    const propios = lista.campos.filter((c) => !c.id.startsWith('_'));
    setForm({
      nombre: e?.nombre ?? '',
      notas: e?.notas ?? '',
      precioMin: texto(e?.precioMin),
      precioMax: texto(e?.precioMax),
      moneda: e?.moneda ?? config.moneda,
      tienda: e?.tienda ?? '',
      ciudad: e?.ciudad ?? busqueda.get('ciudad') ?? '',
      hecho: e?.hecho ?? false,
      campos: Object.fromEntries(propios.map((c) => [c.id, aFormulario(e?.valores[c.id], c)])),
      monedas: Object.fromEntries(
        propios.filter((c) => c.tipo === 'precio').map((c) => {
          const v = e?.valores[c.id];
          return [c.id, v && typeof v === 'object' ? v.moneda : config.moneda];
        }),
      ),
      archivos: {},
    });
  }, [cargado, form, config.moneda, busqueda, lista]);

  if (!cargado || (lista && !form)) return <Cargando />;
  if ((!nuevo && !cargado.e) || !lista || !form) {
    return (
      <>
        <Cabecera titulo={t('Elemento')} atras />
        <p className="vacio">{t('Ya no existe.')}</p>
      </>
    );
  }
  const cambiar = (c: Partial<FormElemento>) => setForm({ ...form, ...c });
  const cambiarCampo = (id: string, v: string | boolean) => setForm({ ...form, campos: { ...form.campos, [id]: v } });
  const monedasDe = (actual: string) => [...new Set([config.moneda, 'EUR', actual])];
  const antes = cargado.e?.valores ?? {};

  /** Monta el elemento; los archivos nuevos se guardan aquí (y los quitados/cambiados se olvidan). */
  const aElemento = async (): Promise<{ e: Elemento; olvidar: string[] }> => {
    // Lo de los campos que ya no están en la lista se conserva (si se vuelven a añadir, reaparece).
    const valores: Record<string, ValorCampo> = { ...antes };
    const olvidar: string[] = [];
    for (const c of lista.campos) {
      if (c.id.startsWith('_')) continue;
      const v = form.campos[c.id];
      delete valores[c.id];
      if (c.tipo === 'archivo') {
        const elegido = form.archivos[c.id];
        const previo = typeof antes[c.id] === 'string' ? (antes[c.id] as string) : undefined;
        if (elegido === undefined) {
          if (previo) valores[c.id] = previo;
        } else {
          if (previo) olvidar.push(previo);
          if (elegido) valores[c.id] = await fotos.nuevoArchivo(elegido);
        }
      } else if (c.tipo === 'siNo') {
        if (v === true) valores[c.id] = true;
      } else if (c.tipo === 'numero') {
        const n = typeof v === 'string' ? Number(v.replace(',', '.')) : NaN;
        if (typeof v === 'string' && v.trim() && Number.isFinite(n)) valores[c.id] = n;
      } else if (c.tipo === 'precio') {
        const n = typeof v === 'string' ? numero(v) : undefined;
        if (n !== undefined) valores[c.id] = { importe: n, moneda: form.monedas[c.id] ?? config.moneda };
      } else if (typeof v === 'string' && v.trim()) {
        valores[c.id] = c.tipo === 'textoLargo' ? v : v.trim();
      }
    }
    const tieneCampo = (id: string) => lista.campos.some((c) => c.id === id);
    const e: Elemento = {
      id: cargado.e?.id ?? crypto.randomUUID(),
      lista: listaId,
      nombre: form.nombre,
      hecho: lista.conHecho ? form.hecho : (cargado.e?.hecho ?? false),
      notas: form.notas,
      // Lo de las columnas de siempre: si la lista ya no tiene ese campo, se deja como estaba.
      precioMin: tieneCampo(CAMPO_PRECIO) ? numero(form.precioMin) : cargado.e?.precioMin,
      precioMax: tieneCampo(CAMPO_PRECIO) ? numero(form.precioMax) : cargado.e?.precioMax,
      moneda: tieneCampo(CAMPO_PRECIO) ? form.moneda : cargado.e?.moneda,
      tienda: tieneCampo(CAMPO_TIENDA) ? form.tienda : cargado.e?.tienda,
      ciudad: tieneCampo(CAMPO_CIUDAD) ? form.ciudad.trim() || undefined : cargado.e?.ciudad,
      gasto: cargado.e?.gasto,
      orden: cargado.e?.orden ?? Math.max(0, ...cargado.todos.filter((x) => x.lista === listaId).map((x) => x.orden + 1)),
      valores,
    };
    return { e, olvidar };
  };
  const guardar = async () => {
    setError(undefined);
    setGuardando(true);
    try {
      const { e, olvidar } = await aElemento();
      if (lista.campos.some((c) => c.id === CAMPO_CIUDAD)) await guardarCiudad(e.ciudad);
      await viaje.guardarElemento(e);
      for (const n of olvidar) await fotos.olvidar(n);
      return e;
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      setError(m === 'pdfGrande' ? t('El PDF pesa demasiado (máximo 1,8 MB).') : m);
      throw err;
    } finally {
      setGuardando(false);
    }
  };

  const campo = (c: CampoLista) => {
    const v = form.campos[c.id];
    switch (c.tipo) {
      case 'rango':
        return (
          <div key={c.id} className="tarjeta">
            <p className="etiqueta">{c.nombre} ({t('opcional')})</p>
            <div className="dos-columnas">
              <Campo etiqueta={t('Mínimo ({moneda})', { moneda: simboloMoneda(form.moneda) })}>
                <input className="entrada" inputMode="decimal" value={form.precioMin} onChange={(e) => cambiar({ precioMin: e.target.value.replace(/[^\d.,]/g, '') })} />
              </Campo>
              <Campo etiqueta={t('Máximo ({moneda})', { moneda: simboloMoneda(form.moneda) })}>
                <input className="entrada" inputMode="decimal" value={form.precioMax} onChange={(e) => cambiar({ precioMax: e.target.value.replace(/[^\d.,]/g, '') })} />
              </Campo>
            </div>
            {monedasDe(form.moneda).length > 1 && (
              <Opciones valor={form.moneda} alCambiar={(moneda) => cambiar({ moneda })} opciones={monedasDe(form.moneda).map((m) => ({ valor: m, texto: m === 'EUR' ? t('Euros €') : `${m} ${simboloMoneda(m)}` }))} />
            )}
          </div>
        );
      case 'ciudad':
        return <CampoCiudad key={c.id} valor={form.ciudad} alCambiar={(ciudad) => cambiar({ ciudad })} />;
      case 'precio': {
        const m = form.monedas[c.id] ?? config.moneda;
        return (
          <div key={c.id} className="tarjeta">
            <Campo etiqueta={`${c.nombre} (${simboloMoneda(m)})`}>
              <input className="entrada" inputMode="decimal" value={String(v ?? '')} onChange={(e) => cambiarCampo(c.id, e.target.value.replace(/[^\d.,]/g, ''))} />
            </Campo>
            {monedasDe(m).length > 1 && (
              <Opciones
                valor={m}
                alCambiar={(moneda) => setForm({ ...form, monedas: { ...form.monedas, [c.id]: moneda } })}
                opciones={monedasDe(m).map((x) => ({ valor: x, texto: x === 'EUR' ? t('Euros €') : `${x} ${simboloMoneda(x)}` }))}
              />
            )}
          </div>
        );
      }
      case 'fecha':
        return (
          <Campo key={c.id} etiqueta={c.nombre} ayuda={c.avisar ? t('Avisa en el móvil 3 días antes, 1 día antes y ese día.') : undefined}>
            <CampoFecha opcional etiqueta={c.nombre} valor={typeof v === 'string' && v ? v : undefined} alCambiar={(f) => cambiarCampo(c.id, f ?? '')} />
          </Campo>
        );
      case 'hora':
        return (
          <Campo key={c.id} etiqueta={c.nombre}>
            <input className="entrada" type="time" value={String(v ?? '')} onChange={(e) => cambiarCampo(c.id, e.target.value)} />
          </Campo>
        );
      case 'numero':
        return (
          <Campo key={c.id} etiqueta={c.nombre}>
            <input className="entrada" inputMode="decimal" value={String(v ?? '')} onChange={(e) => cambiarCampo(c.id, e.target.value.replace(/[^\d.,-]/g, ''))} />
          </Campo>
        );
      case 'enlace':
        return (
          <Campo key={c.id} etiqueta={c.nombre}>
            <div className="fila-ciudad">
              <input className="entrada" type="url" value={String(v ?? '')} placeholder={t('https://…')} onChange={(e) => cambiarCampo(c.id, e.target.value)} />
              {typeof v === 'string' && /^https?:\/\//.test(v) && (
                <a className="accion-foto" href={v} target="_blank" rel="noreferrer" aria-label={t('Abrir el enlace')}>
                  <Icono nombre="enlace" tamano={20} />
                </a>
              )}
            </div>
          </Campo>
        );
      case 'siNo':
        return (
          <label key={c.id} className="interruptor tarjeta" style={{ flexDirection: 'row' }}>
            <span className="negrita">{c.nombre}</span>
            <input type="checkbox" checked={v === true} onChange={(e) => cambiarCampo(c.id, e.target.checked)} />
          </label>
        );
      case 'opciones':
        return (
          <div key={c.id} className="campo">
            <span>{c.nombre}</span>
            <Opciones valor={typeof v === 'string' ? v : ''} alCambiar={(o) => cambiarCampo(c.id, o === v ? '' : o)} opciones={[{ valor: '', texto: '—' }, ...(c.opciones ?? []).map((o) => ({ valor: o, texto: o }))]} />
          </div>
        );
      case 'archivo':
        return (
          <CampoArchivo
            key={c.id}
            etiqueta={c.nombre}
            guardado={typeof antes[c.id] === 'string' ? (antes[c.id] as string) : undefined}
            nuevo={form.archivos[c.id]}
            titulo={form.nombre || c.nombre}
            alCambiar={(b) => setForm({ ...form, archivos: { ...form.archivos, [c.id]: b } })}
          />
        );
      case 'textoLargo':
        return (
          <Campo key={c.id} etiqueta={c.nombre}>
            <textarea className="entrada" rows={3} value={String(v ?? '')} onChange={(e) => cambiarCampo(c.id, e.target.value)} />
          </Campo>
        );
      default:
        if (c.id === CAMPO_TIENDA) {
          return (
            <Campo key={c.id} etiqueta={c.nombre}>
              <input className="entrada" value={form.tienda} onChange={(e) => cambiar({ tienda: e.target.value })} placeholder={t('Opcional')} />
            </Campo>
          );
        }
        return (
          <Campo key={c.id} etiqueta={c.nombre}>
            <input className="entrada" value={String(v ?? '')} onChange={(e) => cambiarCampo(c.id, e.target.value)} />
          </Campo>
        );
    }
  };

  const propuesto = precioPropuesto({ ...(cargado.e ?? ({} as Elemento)), precioMin: numero(form.precioMin), precioMax: numero(form.precioMax), moneda: form.moneda, valores: {} }, lista, config.moneda);

  return (
    <>
      <Cabecera titulo={nuevo ? t('Añadir en {lista}', { lista: lista.nombre }) : t('Editar')} atras />
      <main className="contenido">
        <form
          className="formulario"
          onSubmit={async (ev) => {
            ev.preventDefault();
            if (!form.nombre.trim()) return;
            await guardar().then(
              () => {
                mostrar({ texto: t('Guardado ✓') });
                navegar(-1);
              },
              () => undefined,
            );
          }}
        >
          <Campo etiqueta={t('Qué')}>
            <input className="entrada" required autoFocus={nuevo} value={form.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
          </Campo>

          {lista.campos.map(campo)}

          <Campo etiqueta={t('Notas')}>
            <textarea className="entrada" rows={3} value={form.notas} onChange={(e) => cambiar({ notas: e.target.value })} />
          </Campo>

          {lista.conHecho && (
            <label className="interruptor tarjeta" style={{ flexDirection: 'row' }}>
              <span className="negrita">{t('Hecho')}</span>
              <input type="checkbox" checked={form.hecho} onChange={(e) => cambiar({ hecho: e.target.checked })} />
            </label>
          )}

          {error && <p className="error">{error}</p>}
          <button className="boton shu" disabled={!form.nombre.trim() || guardando}>{t('Guardar')}</button>

          {tiene(config, 'presupuesto') && tienePrecio(lista) && !cargado.e?.gasto && (
            <button
              type="button"
              className="boton claro"
              disabled={!form.nombre.trim() || guardando}
              onClick={async () => {
                // Se guarda tal cual y se abre el gasto ya rellenado; al guardarlo, queda marcado como hecho.
                const e = await guardar().catch(() => undefined);
                if (!e) return;
                const p = precioPropuesto(e, lista, config.moneda) ?? propuesto;
                const q = new URLSearchParams({ concepto: e.nombre, categoria: 'compras', elemento: e.id, moneda: p?.moneda ?? e.moneda ?? config.moneda });
                if (p) q.set('importe', String(p.importe));
                navegar(`/gasto/nuevo?${q}`, { replace: true });
              }}
            >
              <Icono nombre="cartera" tamano={18} />{t('Comprado: apuntar el gasto')}</button>
          )}
          {cargado.e?.gasto && (
            <Link to={`/gasto/${cargado.e.gasto}`} className="boton claro">
              <Icono nombre="cartera" tamano={18} />{t('Ver el gasto apuntado')}</Link>
          )}

          {!nuevo && (
            <button
              type="button"
              className="boton peligro"
              onClick={async () => {
                const e = cargado.e!;
                const archivos = archivosDe(e, lista);
                const borrado = await borrarConDeshacer(
                  `«${e.nombre}»`,
                  () => viaje.borrarElemento(e.id),
                  () => viaje.guardarElemento(e),
                  async () => {
                    for (const n of archivos) await fotos.olvidar(n);
                  },
                  archivos.length,
                );
                if (borrado) navegar(-1);
              }}
            >
              {t('Borrar')}
            </button>
          )}
        </form>
      </main>
    </>
  );
}

/** Elegir la base de un apartado nuevo (Checklist, Compras, Entradas…). */
function ElegirBase({ alElegir, alCancelar }: { alElegir: (b: (typeof BASES_LISTA)[number]) => void; alCancelar: () => void }) {
  return (
    <div className="tarjeta" style={{ marginTop: 10 }}>
      <p className="etiqueta">{t('¿Qué tipo de apartado?')}</p>
      <p className="muy-pequeno secundario" style={{ margin: 0 }}>{t('Es solo el punto de partida: los campos se pueden cambiar después.')}</p>
      <div className="baldosas">
        {BASES_LISTA.map((b) => (
          <button key={b.id} type="button" className="boton claro pequeno" onClick={() => alElegir(b)}>
            <Icono nombre={b.icono} tamano={18} />
            {t(b.nombre)}
          </button>
        ))}
      </div>
      <button type="button" className="accion-texto" onClick={alCancelar}>
        {t('Cancelar')}
      </button>
    </div>
  );
}

/** Editor de las listas propias (en el alta del viaje y en Ajustes): nombre, icono, color y (en Ajustes) sus campos. */
export function EditarListas({ listas, alCambiar, conCampos = false }: { listas: Lista[]; alCambiar: (l: Lista[]) => void; conCampos?: boolean }) {
  const [abierta, setAbierta] = useState<string>();
  const [recien, setRecien] = useState<string>();
  const [eligiendo, setEligiendo] = useState(false);
  const anadir = (b: (typeof BASES_LISTA)[number]) => {
    const l = listaDesdeBase(b, PALETA[(listas.length + 3) % PALETA.length]);
    alCambiar([...listas, l]);
    setRecien(l.id);
    setEligiendo(false);
  };
  const cambiar = (i: number, c: Partial<Lista>) => alCambiar(listas.map((l, j) => (j === i ? { ...l, ...c } : l)));
  return (
    <div className="lista-apartados">
      {listas.map((l, i) => (
        <div key={l.id} className="categoria-editar" style={{ '--c': l.color } as CSSProperties}>
          <div className="fila-ciudad">
            <button type="button" className="icono-categoria" aria-label={t('Icono y color')} aria-expanded={abierta === l.id} onClick={() => setAbierta(abierta === l.id ? undefined : l.id)}>
              <Icono nombre={l.icono} tamano={20} />
            </button>
            <input
              className="entrada"
              value={l.nombre}
              placeholder={t('Equipaje, Compras, Recados…')}
              aria-label={t('Nombre del apartado')}
              autoFocus={recien === l.id}
              onFocus={(e) => recien === l.id && e.target.select()}
              onChange={(e) => cambiar(i, { nombre: e.target.value })}
            />
            <button type="button" className="accion-foto peligro" aria-label={t('Quitar {l}', { l: l.nombre })} onClick={() => alCambiar(listas.filter((_, j) => j !== i))}>
              <Icono nombre="papelera" tamano={20} />
            </button>
          </div>
          {abierta === l.id && (
            <>
              <div className="rejilla-iconos" role="radiogroup" aria-label={t('Icono')}>
                {ICONOS_LISTA.map((ic) => (
                  <button key={ic} type="button" role="radio" aria-checked={l.icono === ic} aria-label={ic} onClick={() => cambiar(i, { icono: ic })}>
                    <Icono nombre={ic} tamano={20} />
                  </button>
                ))}
              </div>
              <div className="paleta" role="radiogroup" aria-label={t('Color')}>
                {PALETA.map((color) => (
                  <button
                    key={color}
                    type="button"
                    role="radio"
                    aria-checked={l.color === color}
                    aria-label={color}
                    className={`muestra ${l.color === color ? 'elegida' : ''}`}
                    style={{ background: color }}
                    onClick={() => cambiar(i, { color })}
                  />
                ))}
              </div>
            </>
          )}
          <p className="muy-pequeno secundario" style={{ margin: '4px 0 0' }}>
            {l.campos.length ? l.campos.map((c) => c.nombre).join(' · ') : t('Solo el nombre')}
            {conCampos && (
              <>
                {' · '}
                <Link to={`/lista/${l.id}/campos`}>{t('Cambiar campos')}</Link>
              </>
            )}
          </p>
        </div>
      ))}
      {eligiendo ? (
        <ElegirBase alElegir={anadir} alCancelar={() => setEligiendo(false)} />
      ) : (
        <button type="button" className="boton anadir" style={{ marginTop: 10 }} onClick={() => setEligiendo(true)}>
          <Icono nombre="mas" tamano={18} />{t('Añadir apartado')}</button>
      )}
    </div>
  );
}

/**
 * Los apartados vuestros del viaje abierto, guardados al momento (sin botón de Guardar). Quitar uno
 * que tiene cosas pide confirmación y se las lleva.
 */
export function ListasDelViaje() {
  const { viaje, fotos, config } = useAlba();
  const [listas, setListas] = useState<Lista[]>();
  useEffect(() => {
    void viaje.config().then((c) => setListas((l) => l ?? c.listas));
  }, [viaje]);
  useGuardadoSolo(listas, async (l) => {
    const c = await viaje.config();
    await viaje.guardarConfig({ ...c, listas: l.filter((x) => x.nombre.trim()).map((x) => ({ ...x, nombre: x.nombre.trim() })) });
  });
  if (!listas) return null;

  const alCambiar = async (nuevas: Lista[]) => {
    for (const quitada of listas.filter((l) => !nuevas.some((n) => n.id === l.id))) {
      const suyos = await viaje.elementos(quitada.id);
      if (suyos.length && !window.confirm(tn(suyos.length, '«{nombre}» tiene 1 cosa: se borrará también en el otro móvil. ¿Quitarlo?', '«{nombre}» tiene {n} cosas: se borrarán también en el otro móvil. ¿Quitarlo?', { nombre: quitada.nombre }))) return;
      const def = config.listas.find((x) => x.id === quitada.id) ?? quitada;
      for (const e of suyos) {
        await viaje.borrarElemento(e.id);
        for (const n of archivosDe(e, def)) await fotos.olvidar(n);
      }
    }
    setListas(nuevas);
  };
  return <EditarListas listas={listas} conCampos alCambiar={(l) => void alCambiar(l)} />;
}

/** Los campos de un apartado: añadir, renombrar, reordenar y quitar; casilla de hecho y orden. Se guarda al momento. */
export function CamposListaPage() {
  const { id = '' } = useParams();
  const { viaje, config } = useAlba();
  const [lista, setLista] = useState<Lista | undefined>(() => config.listas.find((l) => l.id === id));
  const [anadiendo, setAnadiendo] = useState(false);
  // Al abrir la página directamente, la configuración llega un poco después.
  const deConfig = config.listas.find((l) => l.id === id);
  useEffect(() => {
    if (!lista && deConfig) setLista(deConfig);
  }, [lista, deConfig]);
  useGuardadoSolo(lista, async (l) => {
    const c = await viaje.config();
    const campos = l.campos.map((x) => ({ ...x, nombre: x.nombre.trim() || t(NOMBRE_TIPO[x.tipo]) }));
    await viaje.guardarConfig({ ...c, listas: c.listas.map((x) => (x.id === l.id ? { ...l, campos } : x)) });
    // Si cambia qué fecha avisa (o la casilla de hecho), los elementos se ponen al día para los avisos.
    await viaje.recalcularAvisos();
  });
  if (!lista) {
    return (
      <>
        <Cabecera titulo={t('Campos')} atras />
        <p className="vacio">{t('Esta lista ya no existe.')}</p>
      </>
    );
  }
  const cambiar = (c: Partial<Lista>) => setLista({ ...lista, ...c });
  const cambiarCampo = (i: number, c: Partial<CampoLista>) => cambiar({ campos: lista.campos.map((x, j) => (j === i ? { ...x, ...c } : x)) });
  const mover = (i: number, d: -1 | 1) => {
    const campos = [...lista.campos];
    [campos[i], campos[i + d]] = [campos[i + d], campos[i]];
    cambiar({ campos });
  };
  const anadir = (tipo: TipoCampo) => {
    cambiar({ campos: [...lista.campos, nuevoCampo(tipo)] });
    setAnadiendo(false);
  };
  const conFecha = lista.campos.some((c) => c.tipo === 'fecha');

  return (
    <>
      <Cabecera titulo={t('Campos de «{lista}»', { lista: lista.nombre })} atras />
      <main className="contenido">
        <div className="formulario">
          <p className="muy-pequeno secundario" style={{ margin: 0 }}>
            {t('Siempre hay nombre y notas. Quitar un campo no borra lo que tenga escrito: si lo vuelves a añadir, reaparece. Los cambios se guardan solos.')}
          </p>

          {lista.campos.map((c, i) => (
            <div key={c.id} className="tarjeta">
              <div className="fila-ciudad">
                <input className="entrada" value={c.nombre} maxLength={60} aria-label={t('Nombre del campo')} onChange={(e) => cambiarCampo(i, { nombre: e.target.value })} />
                <button type="button" className="accion-foto" disabled={i === 0} aria-label={t('Subir')} onClick={() => mover(i, -1)}>
                  <Icono nombre="subir" tamano={20} />
                </button>
                <button type="button" className="accion-foto" disabled={i === lista.campos.length - 1} aria-label={t('Bajar')} onClick={() => mover(i, 1)}>
                  <Icono nombre="bajar" tamano={20} />
                </button>
                <button type="button" className="accion-foto peligro" aria-label={t('Quitar {l}', { l: c.nombre })} onClick={() => cambiar({ campos: lista.campos.filter((_, j) => j !== i) })}>
                  <Icono nombre="papelera" tamano={20} />
                </button>
              </div>
              <span className="muy-pequeno secundario">{t(NOMBRE_TIPO[c.tipo])}</span>
              {c.tipo === 'opciones' && (
                <Campo etiqueta={t('Opciones (una por línea)')}>
                  <textarea
                    className="entrada"
                    rows={3}
                    value={(c.opciones ?? []).join('\n')}
                    onChange={(e) => cambiarCampo(i, { opciones: e.target.value.split('\n') })}
                    onBlur={(e) => cambiarCampo(i, { opciones: e.target.value.split('\n').map((o) => o.trim()).filter(Boolean) })}
                  />
                </Campo>
              )}
              {c.tipo === 'fecha' && (
                <label className="interruptor" style={{ flexDirection: 'row' }}>
                  <span>
                    <span className="negrita" style={{ display: 'block' }}>{t('Avisar en el móvil')}</span>
                    <span className="muy-pequeno secundario">{t('3 días antes, 1 día antes y ese día (y 15 min antes si hay hora). Con casilla de hecho, también cada día después hasta marcarlo.')}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={c.avisar === true}
                    // Solo un campo de fecha avisa: el primero marcado.
                    onChange={(e) => cambiar({ campos: lista.campos.map((x, j) => (x.tipo === 'fecha' ? { ...x, avisar: j === i ? e.target.checked : false } : x)) })}
                  />
                </label>
              )}
            </div>
          ))}

          {anadiendo ? (
            <div className="tarjeta">
              <p className="etiqueta">{t('Tipo de campo')}</p>
              <div className="baldosas">
                {tiposParaAnadir(lista).map((tp) => (
                  <button key={tp} type="button" className="boton claro pequeno" onClick={() => anadir(tp)}>
                    {t(NOMBRE_TIPO[tp])}
                  </button>
                ))}
              </div>
              <button type="button" className="accion-texto" onClick={() => setAnadiendo(false)}>
                {t('Cancelar')}
              </button>
            </div>
          ) : (
            <button type="button" className="boton anadir" onClick={() => setAnadiendo(true)}>
              <Icono nombre="mas" tamano={18} />{t('Añadir campo')}</button>
          )}

          <label className="interruptor tarjeta" style={{ flexDirection: 'row' }}>
            <span>
              <span className="negrita" style={{ display: 'block' }}>{t('Con casilla de «hecho»')}</span>
              <span className="muy-pequeno secundario">{t('Para tachar lo que ya está (unos vuelos, por ejemplo, no la necesitan).')}</span>
            </span>
            <input type="checkbox" checked={lista.conHecho} onChange={(e) => cambiar({ conHecho: e.target.checked })} />
          </label>

          {conFecha && (
            <div className="campo">
              <span>{t('Orden')}</span>
              <Opciones
                valor={lista.orden}
                alCambiar={(orden) => cambiar({ orden })}
                opciones={[
                  { valor: 'fecha', texto: t('Por fecha') },
                  { valor: 'manual', texto: t('Como se añaden') },
                ]}
              />
            </div>
          )}
        </div>
      </main>
    </>
  );
}

/** Lo de los apartados que cae en ese día (por su primer campo de fecha), para la ficha del día y Hoy. */
export function ElementosDelDia({ fecha }: { fecha: string }) {
  const { config, fotos } = useAlba();
  const elementos = useConsulta(({ viaje }) => viaje.elementos(), []);
  const delDia = (elementos ?? []).flatMap((e) => {
    const l = config.listas.find((x) => x.id === e.lista);
    const f = l && fechaDe(e, l);
    return l && f?.fecha === fecha ? [{ e, l, hora: f.hora }] : [];
  });
  delDia.sort((a, b) => (a.hora ?? '99').localeCompare(b.hora ?? '99'));
  useEffect(() => {
    if (delDia.length) void fotos.precargar(delDia.flatMap(({ e, l }) => archivosDe(e, l)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elementos, fotos]);
  if (!delDia.length) return null;
  return (
    <section className="seccion">
      <p className="etiqueta">{t('De vuestros apartados')}</p>
      <div className="lista">
        {delDia.map(({ e, l }) => (
          <Fragment key={e.id}>
            <FilaElemento e={e} lista={l} conLista sin={l.campos.filter((c) => c.tipo === 'fecha').map((c) => c.id)} />
          </Fragment>
        ))}
      </div>
    </section>
  );
}
