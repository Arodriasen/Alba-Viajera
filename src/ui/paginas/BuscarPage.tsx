import { useState } from 'react';
import { Link } from 'react-router-dom';

import { coincide, fragmento } from '@/domain/buscar';
import { t } from '@/domain/i18n';
import { textoCampo } from '@/domain/listas';
import { fechaCorta } from '@/domain/viaje';

import { useAlba, useConsulta } from '../AlbaViajera';
import { Cabecera } from '../componentes/comunes';
import { Icono, type NombreIcono } from '../componentes/Icono';

interface Resultado {
  clave: string;
  to: string;
  titulo: string;
  detalle?: string;
}
interface Grupo {
  nombre: string;
  icono: NombreIcono;
  resultados: Resultado[];
}

const MAX_POR_GRUPO = 25;

/** Buscar en todo el viaje abierto: días, reservas, hoteles, atracciones, vuestros apartados y gastos. */
export function BuscarPage() {
  const { config } = useAlba();
  const [consulta, setConsulta] = useState('');
  const datos = useConsulta(
    async ({ viaje }) => ({
      dias: await viaje.dias(),
      reservas: await viaje.reservas(),
      alojamientos: await viaje.alojamientos(),
      atracciones: await viaje.atracciones(),
      elementos: await viaje.elementos(),
      gastos: await viaje.gastos(),
    }),
    [],
  );

  const q = consulta.trim();
  const grupos: Grupo[] =
    !datos || q.length < 2
      ? []
      : [
          {
            nombre: t('Días'),
            icono: 'calendario' as NombreIcono,
            resultados: datos.dias
              .filter((d) => coincide(q, [d.titulo, d.ciudad, d.notas, ...d.plan]))
              .map((d) => ({ clave: `d${d.fecha}`, to: `/dia/${d.fecha}`, titulo: `${fechaCorta(d.fecha)} · ${d.titulo}`, detalle: fragmento(q, [...d.plan, d.notas]) })),
          },
          {
            nombre: t('Reservas'),
            icono: 'ticket' as NombreIcono,
            resultados: datos.reservas
              .filter((r) => coincide(q, [r.titulo, r.notas]))
              .map((r) => ({ clave: `r${r.id}`, to: `/reserva/${r.id}`, titulo: r.titulo, detalle: r.fechaUso ? fechaCorta(r.fechaUso) : fragmento(q, [r.notas]) })),
          },
          {
            nombre: t('Hoteles'),
            icono: 'cama' as NombreIcono,
            resultados: datos.alojamientos
              .filter((a) => coincide(q, [a.nombre, a.ciudad, a.direccion, a.direccionJa, a.notas]))
              .map((a) => ({ clave: `h${a.id}`, to: `/alojamiento/${a.id}`, titulo: a.nombre, detalle: a.ciudad })),
          },
          {
            nombre: t('Parques'),
            icono: 'parque' as NombreIcono,
            resultados: datos.atracciones
              .filter((a) => coincide(q, [a.nombre, a.zona, a.notas]))
              .map((a) => ({ clave: `a${a.id}`, to: `/atraccion/${a.id}`, titulo: a.nombre, detalle: [a.parque.toUpperCase(), a.zona].filter(Boolean).join(' · ') })),
          },
          ...config.listas.map((l) => ({
            nombre: l.nombre,
            icono: l.icono as NombreIcono,
            resultados: datos.elementos
              .filter((e) => e.lista === l.id)
              .filter((e) => coincide(q, [e.nombre, e.notas, ...l.campos.map((c) => textoCampo(e, c, config.moneda))]))
              .map((e) => ({ clave: `e${e.id}`, to: `/elemento/${e.id}`, titulo: e.nombre, detalle: fragmento(q, [e.notas, ...l.campos.map((c) => textoCampo(e, c, config.moneda))]) })),
          })),
          {
            nombre: t('Gastos'),
            icono: 'cartera' as NombreIcono,
            resultados: datos.gastos
              .filter((g) => coincide(q, [g.concepto, g.notas]))
              .map((g) => ({ clave: `g${g.id}`, to: `/gasto/${g.id}`, titulo: g.concepto, detalle: fechaCorta(g.fecha) })),
          },
        ].filter((g) => g.resultados.length);
  const total = grupos.reduce((n, g) => n + g.resultados.length, 0);

  return (
    <>
      <Cabecera titulo={t('Buscar')} atras />
      <main className="contenido">
        <div className="buscador">
          <input
            className="entrada"
            type="search"
            enterKeyHint="search"
            autoFocus
            value={consulta}
            placeholder={t('Yoshi, Ghibli, onsen, Kioto…')}
            aria-label={t('Buscar en todo el viaje')}
            onChange={(e) => setConsulta(e.target.value)}
          />
        </div>
        {q.length < 2 ? (
          <p className="vacio">{t('Busca en los días, reservas, hoteles, parques, vuestros apartados y gastos.')}</p>
        ) : !datos ? null : total === 0 ? (
          <p className="vacio">{t('Nada con «{q}».', { q })}</p>
        ) : (
          grupos.map((g) => (
            <section key={g.nombre} className="seccion resultado-grupo">
              <p className="etiqueta">
                {g.nombre} ({g.resultados.length})
              </p>
              <div className="lista">
                {g.resultados.slice(0, MAX_POR_GRUPO).map((r) => (
                  <Link key={r.clave} to={r.to} className="fila">
                    <Icono nombre={g.icono} tamano={18} />
                    <span className="texto">
                      <span className="negrita recorte">{r.titulo}</span>
                      {r.detalle && <span className="muy-pequeno secundario recorte">{r.detalle}</span>}
                    </span>
                    <span className="flecha">
                      <Icono nombre="chevron" tamano={18} />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ))
        )}
      </main>
    </>
  );
}
