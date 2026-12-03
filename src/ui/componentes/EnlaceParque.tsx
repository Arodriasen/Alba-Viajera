import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';

import { parqueDelDia } from '@/domain/parques';
import type { Fecha } from '@/domain/viaje';
import { medidos } from '@/domain/viajeros';

import { useAlba } from '../AlbaViajera';
import { Icono } from './Icono';
import { t } from '@/domain/i18n';

/** En un día de parque, acceso a su guía (con el viajero de los parques, por defecto Alba). */
export function EnlaceParque({ fecha }: { fecha: Fecha }) {
  const { config } = useAlba();
  const p = parqueDelDia(fecha, config);
  if (!p) return null;
  const personas = medidos(config.viajeros);
  const quien = personas.length === 1 ? personas[0] : undefined;
  return (
    <Link to={`/parque/${p.id}`} className="parque-mini enlace-parque" style={{ '--c': p.color } as CSSProperties}>
      <span className="kanji-peq">{p.kanji}</span>
      <span style={{ flex: 1 }}>
        <span className="negrita" style={{ display: 'block' }}>{quien ? t('Guía del parque con {quien}', { quien: quien.nombre }) : t('Guía del parque')}</span>
        <span className="muy-pequeno">{personas.length > 1 ? t('Qué puede montar cada uno según su altura, Rider Swap y lo imprescindible') : t('Qué puede hacer según su altura, Rider Swap y lo imprescindible')}</span>
      </span>
      <Icono nombre="chevron" tamano={20} />
    </Link>
  );
}
