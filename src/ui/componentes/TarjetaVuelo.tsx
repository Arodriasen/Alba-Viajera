import { enlaceEstadoVuelo, fechaCorta, horaAeropuerto } from '@/domain/viaje';

import { useAlba } from '../AlbaViajera';
import { Icono } from './Icono';
import { t } from '@/domain/i18n';

/**
 * El vuelo de ida o de vuelta: número, aerolínea, terminal, a qué hora estar en el aeropuerto y el enlace a su
 * estado. Con `siHayDatos`, no sale nada si en Ajustes no se ha escrito ni número, ni aerolínea, ni terminal.
 * `facturacion`: la facturación online ya está abierta (se dice en la tarjeta).
 */
export function TarjetaVuelo({ tramo, siHayDatos = false, facturacion = false }: { tramo: 'ida' | 'vuelta'; siHayDatos?: boolean; facturacion?: boolean }) {
  const { config } = useAlba();
  const v = config.vuelos[tramo];
  const hayDatos = Boolean(v.numero || v.aerolinea || v.terminal);
  if (siHayDatos && !hayDatos) return null;
  const fecha = tramo === 'ida' ? config.inicio : config.vueltaFecha;
  const hora = tramo === 'ida' ? config.horaSalida : config.horaVuelta;
  const donde = tramo === 'ida' ? t('hora de {ciudad}', { ciudad: config.salida.ciudad || t('casa') }) : t('hora de {destino}', { destino: config.destino });
  const aeropuerto = horaAeropuerto(hora);
  const estado = enlaceEstadoVuelo(v.numero);
  const detalle = [v.numero.toUpperCase(), v.aerolinea, v.terminal && (/^t/i.test(v.terminal) ? v.terminal : t('Terminal {terminal}', { terminal: v.terminal }))].filter(Boolean).join(' · ');

  return (
    <div className="tarjeta fila-tarjeta destacada">
      <span className="icono-redondo">
        <Icono nombre="vuelos" tamano={20} />
      </span>
      <span className="texto">
        <span className="etiqueta">
          {tramo === 'ida' ? t('Vuelo de ida') : t('Vuelo de vuelta')} · {fechaCorta(fecha)} · {hora} ({donde})
        </span>
        {detalle && <span className="negrita">{detalle}</span>}
        {facturacion && <span className="pequeno exito">{t('Facturación online abierta')}</span>}
        {aeropuerto && <span className="pequeno secundario">{t('Estar en el aeropuerto hacia las {aeropuerto} (unas 3 h antes).', { aeropuerto })}</span>}
      </span>
      {estado && (
        <a className="accion-texto" href={estado} target="_blank" rel="noreferrer">
          Estado <Icono nombre="enlace" tamano={14} />
        </a>
      )}
    </div>
  );
}
