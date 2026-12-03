import { tiene } from '@/domain/config';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { fechaCorta, type Trayecto } from '@/domain/viaje';

import { useAlba, useConsulta } from '../AlbaViajera';
import { CampoFecha } from '../componentes/CampoFecha';
import { Cabecera, Cargando } from '../componentes/comunes';
import { useBorrarConDeshacer, useMensaje } from '../componentes/gestos';
import { Campo, Opciones } from '../componentes/formulario';
import { t } from '@/domain/i18n';

interface Form {
  fecha: string;
  hora: string;
  titulo: string;
  origen: string;
  destino: string;
  pasos: string;
  duracion: string;
  jrPass: 'si' | 'no' | '?';
  notas: string;
}

/** Nuevo (/trayecto/nuevo?fecha=…) o editar (/trayecto/:id). */
export function EditarTrayectoPage() {
  const { id } = useParams();
  const [busqueda] = useSearchParams();
  const nuevo = !id || id === 'nuevo';
  const { viaje, config } = useAlba();
  const navegar = useNavigate();
  const mostrar = useMensaje();
  const borrarConDeshacer = useBorrarConDeshacer();
  const cargado = useConsulta(async ({ viaje: v }) => ({ t: nuevo ? undefined : await v.trayecto(id!), todos: await v.trayectos() }), [id]);
  const [form, setForm] = useState<Form>();

  useEffect(() => {
    if (form || !cargado) return;
    const actual = cargado.t;
    setForm({
      fecha: actual?.fecha ?? busqueda.get('fecha') ?? config.inicio,
      hora: actual?.hora ?? '',
      titulo: actual?.titulo ?? '',
      origen: actual?.origen ?? '',
      destino: actual?.destino ?? '',
      pasos: actual?.pasos.join('\n') ?? '',
      duracion: actual?.duracion ?? '',
      jrPass: actual?.jrPass === true ? 'si' : actual?.jrPass === false ? 'no' : '?',
      notas: actual?.notas ?? '',
    });
  }, [cargado, form, busqueda, config.inicio]);

  if (!form || !cargado) return <Cargando />;
  if (!nuevo && !cargado.t) {
    return (
      <>
        <Cabecera titulo={t('Trayecto')} atras />
        <p className="vacio">{t('Este trayecto ya no existe.')}</p>
      </>
    );
  }

  const cambiar = (c: Partial<Form>) => setForm({ ...form, ...c });
  const guardar = async () => {
    const otrosDelDia = cargado.todos.filter((x) => x.fecha === form.fecha && x.id !== cargado.t?.id);
    const trayecto: Trayecto = {
      id: cargado.t?.id ?? crypto.randomUUID(),
      fecha: form.fecha,
      hora: form.hora || undefined,
      titulo: form.titulo.trim() || [form.origen, form.destino].filter(Boolean).join(' → ') || t('Trayecto'),
      origen: form.origen,
      destino: form.destino,
      pasos: form.pasos.split('\n'),
      duracion: form.duracion,
      jrPass: form.jrPass === 'si' ? true : form.jrPass === 'no' ? false : undefined,
      notas: form.notas,
      orden: cargado.t?.orden ?? Math.max(0, ...otrosDelDia.map((x) => x.orden)) + 1,
    };
    await viaje.guardarTrayecto(trayecto);
    mostrar({ texto: t('Guardado ✓') });
    navegar(-1);
  };

  return (
    <>
      <Cabecera titulo={nuevo ? t('Nuevo trayecto') : t('Editar trayecto')} atras />
      <main className="contenido">
        <form
          className="formulario"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <Campo etiqueta={t('Título')} ayuda={t('Si lo dejas vacío: «origen → destino».')}>
            <input className="entrada" value={form.titulo} onChange={(e) => cambiar({ titulo: e.target.value })} />
          </Campo>
          <div className="dos-columnas">
            <Campo etiqueta={t('Día')}>
              <CampoFecha etiqueta={t('Día')} min={config.inicio} max={config.fin} valor={form.fecha} alCambiar={(fecha) => fecha && cambiar({ fecha })} />
            </Campo>
            <Campo etiqueta={t('Hora')}>
              <input className="entrada" type="time" value={form.hora} onChange={(e) => cambiar({ hora: e.target.value })} />
            </Campo>
          </div>
          <Campo etiqueta={t('Desde')} ayuda={t('Vacío = desde donde esté el móvil.')}>
            <input className="entrada" value={form.origen} onChange={(e) => cambiar({ origen: e.target.value })} placeholder={t('Estación, hotel, dirección…')} />
          </Campo>
          <Campo etiqueta={t('Hasta')} ayuda={t('Lo que se busca en Google Maps / NAVITIME.')}>
            <input className="entrada" value={form.destino} onChange={(e) => cambiar({ destino: e.target.value })} />
          </Campo>
          <Campo etiqueta={t('Pasos')} ayuda={t('Uno por línea: línea de tren, transbordos, salidas…')}>
            <textarea className="entrada" rows={5} value={form.pasos} onChange={(e) => cambiar({ pasos: e.target.value })} />
          </Campo>
          <Campo etiqueta={t('Duración')}>
            <input className="entrada" value={form.duracion} onChange={(e) => cambiar({ duracion: e.target.value })} placeholder={t('~45 min')} />
          </Campo>
          {tiene(config, 'jrpass') && (
          <div className="campo">
            <span>{t('¿Lo cubre el JR Pass?')}</span>
            <Opciones
              valor={form.jrPass}
              alCambiar={(jrPass) => cambiar({ jrPass })}
              opciones={[
                { valor: 'si', texto: t('Sí') },
                { valor: 'no', texto: t('No') },
                { valor: '?', texto: t('Sin decir') },
              ]}
            />
          </div>
          )}
          <Campo etiqueta={t('Notas')}>
            <textarea className="entrada" rows={3} value={form.notas} onChange={(e) => cambiar({ notas: e.target.value })} />
          </Campo>
          <button className="boton shu">{t('Guardar')}</button>
          {!nuevo && (
            <button
              type="button"
              className="boton peligro"
              onClick={async () => {
                const tr = cargado.t!;
                await borrarConDeshacer(t('el trayecto del {fecha}', { fecha: fechaCorta(form.fecha) }), () => viaje.borrarTrayecto(tr.id), () => viaje.guardarTrayecto(tr));
                navegar(-1);
              }}
            >
              Borrar trayecto
            </button>
          )}
        </form>
      </main>
    </>
  );
}
