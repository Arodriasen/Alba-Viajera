import { useEffect, useState } from 'react';

import { t } from '@/domain/i18n';
import {
  activarAvisos,
  avisoDePrueba,
  cambiarPreferencias,
  desactivarAvisos,
  estadoAvisos,
  preferenciasAvisos,
  type EstadoAvisos,
  type PreferenciasAvisos,
} from '@/infrastructure/avisos';

import { Campo } from './formulario';

function mensajeDeError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (m === 'permiso') return t('No has dado permiso para los avisos.');
  if (m === 'sinConfigurar') return t('Los avisos aún no están configurados en el servidor.');
  return m;
}

/**
 * Avisos de las reservas que salen a la venta, en ESTE móvil (cada uno activa los suyos). Va en Ajustes; no es parte del
 * formulario del viaje: cada cambio se guarda al momento.
 */
export function AvisosDelMovil() {
  const [estado, setEstado] = useState<EstadoAvisos>();
  const [pref, setPref] = useState<PreferenciasAvisos>(preferenciasAvisos);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string>();
  const [aviso, setAviso] = useState<string>();

  useEffect(() => {
    estadoAvisos().then(setEstado, () => setEstado({ tipo: 'apagado' }));
  }, []);

  const hacer = async (accion: () => Promise<void>, hecho?: string) => {
    setOcupado(true);
    setError(undefined);
    setAviso(undefined);
    try {
      await accion();
      setEstado(await estadoAvisos());
      if (hecho) setAviso(hecho);
    } catch (e) {
      setError(mensajeDeError(e));
      setEstado(await estadoAvisos().catch(() => undefined));
    } finally {
      setOcupado(false);
    }
  };

  const cambiar = (c: Partial<PreferenciasAvisos>) => {
    const p = { ...pref, ...c };
    setPref(p);
    if (estado?.tipo === 'activo') void hacer(() => cambiarPreferencias(p));
  };

  if (!estado) return null;
  const activo = estado.tipo === 'activo';

  return (
    <section className="tarjeta">
      <p className="etiqueta">{t('Avisos en este móvil')}</p>
      <p className="muy-pequeno secundario" style={{ margin: 0 }}>
        {t('De las reservas pendientes con fecha de venta: 3 días antes, 1 día antes, el mismo día y 15 minutos antes de la venta. Cada móvil activa los suyos.')}
      </p>

      {estado.tipo === 'noSoportado' && (
        <p className="pequeno" style={{ margin: 0 }}>
          {estado.instalar
            ? t('Para recibir avisos, abre Alba Viajera desde su icono en la pantalla de inicio (en Safari no se puede).')
            : t('Este navegador no admite avisos.')}
        </p>
      )}
      {estado.tipo === 'bloqueado' && (
        <p className="pequeno" style={{ margin: 0 }}>
          {t('Los avisos están bloqueados. Actívalos en los ajustes del iPhone → Notificaciones → Alba Viajera.')}
        </p>
      )}

      {(estado.tipo === 'apagado' || activo) && (
        <>
          <Campo etiqueta={t('Hora de los avisos')} ayuda={t('En la hora de este móvil (en Japón, la de Japón).')}>
            <input className="entrada" type="time" value={pref.hora} disabled={ocupado} onChange={(e) => e.target.value && cambiar({ hora: e.target.value })} />
          </Campo>
          <label className="interruptor tarjeta" style={{ flexDirection: 'row' }}>
            <span>
              <span className="negrita" style={{ display: 'block' }}>{t('Recordatorio diario')}</span>
              <span className="muy-pequeno secundario">{t('Después de la venta, un aviso cada día hasta que la reserva esté hecha o descartada.')}</span>
            </span>
            <input type="checkbox" checked={pref.diarios} disabled={ocupado} onChange={(e) => cambiar({ diarios: e.target.checked })} />
          </label>
          <label className="interruptor tarjeta" style={{ flexDirection: 'row' }}>
            <span>
              <span className="negrita" style={{ display: 'block' }}>{t('Terremotos y alertas en Japón')}</span>
              <span className="muy-pequeno secundario">
                {t('Solo durante el viaje, donde estéis ese día: terremotos desde intensidad 3 (4 de noche), tsunamis y alertas serias de la JMA. No sustituye a la alerta temprana de terremotos del móvil.')}
              </span>
            </span>
            <input type="checkbox" checked={pref.alertas} disabled={ocupado} onChange={(e) => cambiar({ alertas: e.target.checked })} />
          </label>
          {activo ? (
            <div className="dos-columnas">
              <button type="button" className="boton claro" disabled={ocupado} onClick={() => void hacer(avisoDePrueba, t('Aviso mandado: debería llegar en unos segundos.'))}>
                {t('Probar aviso')}
              </button>
              <button type="button" className="boton claro" disabled={ocupado} onClick={() => void hacer(desactivarAvisos)}>
                {t('Desactivar')}
              </button>
            </div>
          ) : (
            <button type="button" className="boton shu" disabled={ocupado} onClick={() => void hacer(() => activarAvisos(pref), t('Avisos activados en este móvil.'))}>
              {t('Activar avisos')}
            </button>
          )}
        </>
      )}
      {aviso && <p className="pequeno" style={{ margin: 0 }}>{aviso}</p>}
      {error && <p className="pequeno error" style={{ margin: 0 }}>{error}</p>}
    </section>
  );
}
