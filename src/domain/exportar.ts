/**
 * Exportar un viaje a hojas de cálculo (TypeScript puro: qué hojas, columnas y filas). El paso a .xlsx va
 * en infraestructura. Solo salen los apartados que tiene el viaje.
 */

import { tiene, type ConfigViaje } from './config';
import { enMoneda, resumir, type Gasto, type Presupuesto } from './gastos';
import { CAMPO_CIUDAD, CAMPO_PRECIO, CAMPO_TIENDA, camposDeSiempre, ordenarElementos, type Elemento } from './listas';
import type { EntradaDiario } from './diario';
import { t } from './i18n';
import { tituloDelViaje } from './viajes';
import { alojamientoDeLaNoche, diasEntre, fechasDelViaje, type Alojamiento, type Dia, type Fecha, type Reserva, type Trayecto } from './viaje';

export type TipoColumna = 'texto' | 'numero' | 'euros' | 'fecha' | 'largo';
export interface Columna {
  titulo: string;
  tipo: TipoColumna;
  /** Ancho en caracteres. */
  ancho: number;
}
/** Una celda: texto, número o fecha (AAAA-MM-DD en columnas de tipo fecha); null = vacía. */
export type Celda = string | number | null;
export interface Hoja {
  nombre: string;
  columnas: Columna[];
  filas: Celda[][];
  /** Última fila en negrita (totales). */
  conTotal?: boolean;
}

export interface DatosViaje {
  config: ConfigViaje;
  dias: Dia[];
  alojamientos: Alojamiento[];
  trayectos: Trayecto[];
  reservas: Reserva[];
  gastos: Gasto[];
  presupuesto: Presupuesto;
  elementos: Elemento[];
  /** El diario (solo los días escritos). */
  diario?: EntradaDiario[];
}

const c = (titulo: string, tipo: TipoColumna = 'texto', ancho = 16): Columna => ({ titulo, tipo, ancho });
const v = (t: string | undefined | null) => (t && t.trim() ? t.trim() : null);
const siNo = (b: boolean | undefined) => (b === undefined ? null : b ? t('Sí') : t('No'));

const estadoHotel = (): Record<Alojamiento['estado'], string> => ({ reservado: t('Reservado'), pendiente: t('Por decidir'), cancelar: t('Cancelar'), cancelado: t('Cancelado') });
const estadoReserva = (): Record<Reserva['estado'], string> => ({ pendiente: t('Pendiente'), comprada: t('Comprada'), descartada: t('Descartada') });

/** Excel no admite en el nombre de una hoja : \ / ? * [ ] ni más de 31 caracteres; y no pueden repetirse. */
export function nombreDeHoja(nombre: string, usados: Set<string>): string {
  const base = (nombre.replace(/[:\\/?*[\]]/g, ' ').replace(/\s+/g, ' ').trim() || t('Hoja')).slice(0, 31);
  let n = base;
  for (let i = 2; usados.has(n.toLowerCase()); i++) n = `${base.slice(0, 31 - String(i).length - 1)} ${i}`;
  usados.add(n.toLowerCase());
  return n;
}

export function hojasDelViaje(d: DatosViaje): Hoja[] {
  const { config } = d;
  const hojas: Hoja[] = [];
  const nombreCategoria = new Map(d.presupuesto.categorias.map((x) => [x.id, x.nombre]));
  const conPresupuesto = tiene(config, 'presupuesto');
  const r = resumir(d.gastos, d.presupuesto);

  // Resumen
  const resumen: Celda[][] = [
    [t('Viaje'), tituloDelViaje(config.destino, config.nombre)],
    [t('Salida'), textoFecha(config.inicio)],
    [t('Vuelta a casa'), textoFecha(config.fin)],
    [t('Días'), diasEntre(config.inicio, config.fin) + 1],
    [t('Hoteles'), d.alojamientos.filter((a) => a.estado !== 'cancelado').length],
    [t('Ciudades'), config.ciudades.map((x) => x.nombre).join(', ') || null],
  ];
  for (const [tramo, titulo, fecha, hora] of [
    ['ida', t('Vuelo de ida'), config.inicio, config.horaSalida],
    ['vuelta', t('Vuelo de vuelta'), config.vueltaFecha, config.horaVuelta],
  ] as const) {
    const x = config.vuelos[tramo];
    resumen.push([titulo, [`${textoFecha(fecha)} ${hora}`, x.numero.toUpperCase(), x.aerolinea, x.terminal].filter(Boolean).join(' · ')]);
  }
  if (conPresupuesto) resumen.push(['Previsto (€)', round2(r.previsto)], ['Gastado (€)', round2(r.gastado)], ['Queda (€)', round2(r.queda)]);
  // Columna de valores mixta (texto y cifras): las fechas van ya escritas.
  hojas.push({ nombre: t('Resumen'), columnas: [c('', 'texto', 18), c('', 'texto', 40)], filas: resumen });

  // Itinerario: todos los días del viaje, aunque no tengan plan.
  const porFecha = new Map(d.dias.map((x) => [x.fecha, x]));
  const fechas = [...new Set([...fechasDelViaje(config), ...d.dias.map((x) => x.fecha)])].sort();
  hojas.push({
    nombre: t('Itinerario'),
    columnas: [c(t('Día'), 'fecha', 12), c(t('Ciudad'), 'texto', 14), c(t('Título'), 'texto', 30), c(t('Plan'), 'largo', 60), c(t('Hotel esa noche'), 'texto', 28), c(t('Notas'), 'largo', 40)],
    filas: fechas.map((f) => {
      const dia = porFecha.get(f);
      return [f, v(dia?.ciudad), v(dia?.titulo), dia?.plan.length ? dia.plan.join('\n') : null, alojamientoDeLaNoche(d.alojamientos, f)?.nombre ?? null, v(dia?.notas)];
    }),
  });

  if (d.diario?.length) {
    hojas.push({
      nombre: t('Diario'),
      columnas: [c(t('Día'), 'fecha', 12), c(t('Título'), 'texto', 30), c(t('Diario'), 'largo', 90)],
      filas: d.diario.map((e) => [e.fecha, v(porFecha.get(e.fecha)?.titulo), e.texto.trim()]),
    });
  }

  hojas.push({
    nombre: t('Hoteles'),
    columnas: [
      c(t('Nombre'), 'texto', 30),
      c(t('Ciudad'), 'texto', 14),
      c(t('Entrada'), 'fecha', 12),
      c(t('Salida'), 'fecha', 12),
      c(t('Noches'), 'numero', 8),
      c('Check-in', 'texto', 9),
      c('Check-out', 'texto', 9),
      c(t('Estado'), 'texto', 12),
      c(t('Precio'), 'texto', 12),
      c(t('Pagado'), 'texto', 8),
      c(t('Dirección'), 'largo', 36),
      c(t('Dirección (local)'), 'largo', 30),
      c(t('Enlace'), 'texto', 30),
      c(t('Notas'), 'largo', 36),
    ],
    filas: [...d.alojamientos]
      .sort((a, b) => (a.entrada ?? '9').localeCompare(b.entrada ?? '9'))
      .map((a) => [
        a.nombre,
        v(a.ciudad),
        a.entrada ?? null,
        a.salida ?? null,
        a.entrada && a.salida ? diasEntre(a.entrada, a.salida) : null,
        v(a.checkin),
        v(a.checkout),
        estadoHotel()[a.estado],
        a.precio ? enMoneda(a.precio, a.moneda ?? 'EUR') : null,
        a.precio ? siNo(a.pagado) : null,
        v(a.direccion),
        v(a.direccionJa),
        v(a.enlace),
        v(a.notas),
      ]),
  });

  if (d.trayectos.length) {
    hojas.push({
      nombre: t('Trayectos'),
      columnas: [c(t('Día'), 'fecha', 12), c(t('Hora'), 'texto', 7), c(t('Trayecto'), 'texto', 28), c(t('Desde'), 'texto', 20), c(t('Hasta'), 'texto', 20), c(t('Pasos'), 'largo', 50), c(t('Duración'), 'texto', 10), ...(tiene(config, 'jrpass') ? [c(t('JR Pass'), 'texto', 8)] : []), c(t('Notas'), 'largo', 36)],
      filas: [...d.trayectos]
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora ?? '').localeCompare(b.hora ?? '') || a.orden - b.orden)
        .map((t) => [
          t.fecha,
          v(t.hora),
          t.titulo,
          v(t.origen),
          v(t.destino),
          t.pasos.length ? t.pasos.join('\n') : null,
          v(t.duracion),
          ...(tiene(config, 'jrpass') ? [siNo(t.jrPass)] : []),
          v(t.notas),
        ]),
    });
  }

  if (tiene(config, 'reservas')) {
    hojas.push({
      nombre: t('Reservas'),
      columnas: [c(t('Reserva'), 'texto', 32), c(t('Día'), 'fecha', 12), c(t('Hora'), 'texto', 7), c(t('Estado'), 'texto', 12), c(t('Sale a la venta'), 'texto', 17), c(t('Enlace'), 'texto', 30), c(t('Notas'), 'largo', 40)],
      filas: [...d.reservas]
        .sort((a, b) => (a.fechaUso ?? '9').localeCompare(b.fechaUso ?? '9') || a.titulo.localeCompare(b.titulo))
        .map((x) => [x.titulo, x.fechaUso ?? null, v(x.horaUso), estadoReserva()[x.estado], x.venta ? textoFechaHora(x.venta) : null, v(x.enlace), v(x.notas)]),
    });
  }

  if (conPresupuesto) {
    hojas.push({
      nombre: t('Gastos'),
      columnas: [c(t('Día'), 'fecha', 12), c(t('Concepto'), 'texto', 32), c(t('Categoría'), 'texto', 18), c(t('Importe'), 'numero', 11), c(t('Moneda'), 'texto', 8), c(t('Euros'), 'euros', 11), ...(tiene(config, 'taxfree') ? [c(t('Tax Free'), 'texto', 8)] : []), c(t('Ticket'), 'texto', 7), c(t('Notas'), 'largo', 36)],
      filas: [...d.gastos]
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.concepto.localeCompare(b.concepto))
        .map((g) => [
          g.fecha,
          g.concepto,
          nombreCategoria.get(g.categoria) ?? t('Sin categoría'),
          g.importe,
          g.moneda,
          Math.round(g.euros * 100) / 100,
          ...(tiene(config, 'taxfree') ? [g.taxFree ? t('Sí') : null] : []),
          g.foto ? t('Sí') : null,
          v(g.notas),
        ]),
    });
    hojas.push({
      nombre: t('Presupuesto'),
      columnas: [c(t('Categoría'), 'texto', 24), c(t('Previsto'), 'euros', 12), c(t('Gastado'), 'euros', 12), c(t('Diferencia'), 'euros', 12), c(t('Gastos'), 'numero', 8)],
      filas: [
        ...r.categorias.map((x) => [x.categoria.nombre, x.previsto, round2(x.gastado), round2(x.previsto - x.gastado), x.gastos.length]),
        [t('Total'), r.previsto, round2(r.gastado), round2(r.queda), d.gastos.length],
      ],
      conTotal: true,
    });
  }

  // Cada apartado, con sus columnas: las de sus campos (los archivos no van en el Excel).
  for (const lista of config.listas) {
    const campos = (lista.campos ?? camposDeSiempre()).filter((x) => x.tipo !== 'archivo');
    const conHecho = lista.conHecho !== false;
    const suyos = ordenarElementos(
      d.elementos.filter((e) => e.lista === lista.id),
      { ...lista, campos, conHecho, orden: lista.orden ?? 'manual' },
    ).sort((a, b) => (lista.orden === 'fecha' ? 0 : a.orden - b.orden));
    const columnas: Columna[] = [c(t('Qué'), 'texto', 30), ...(conHecho ? [c(t('Hecho'), 'texto', 7)] : [])];
    const celdas: ((e: Elemento) => Celda[])[] = [(e) => [e.nombre, ...(conHecho ? [e.hecho ? t('Sí') : t('No')] : [])]];
    for (const campo of campos) {
      const valor = (e: Elemento) => e.valores?.[campo.id];
      if (campo.id === CAMPO_PRECIO) {
        columnas.push(c(t('Precio mín.'), 'numero', 11), c(t('Precio máx.'), 'numero', 11), c(t('Moneda'), 'texto', 8));
        celdas.push((e) => [e.precioMin ?? null, e.precioMax ?? null, e.precioMin !== undefined || e.precioMax !== undefined ? (e.moneda ?? config.moneda) : null]);
      } else if (campo.id === CAMPO_TIENDA) {
        columnas.push(c(campo.nombre, 'texto', 20));
        celdas.push((e) => [v(e.tienda)]);
      } else if (campo.id === CAMPO_CIUDAD) {
        columnas.push(c(campo.nombre, 'texto', 14));
        celdas.push((e) => [v(e.ciudad)]);
      } else if (campo.tipo === 'precio') {
        columnas.push(c(campo.nombre, 'numero', 11), c(t('Moneda'), 'texto', 8));
        celdas.push((e) => {
          const x = valor(e);
          return x && typeof x === 'object' ? [x.importe, x.moneda] : [null, null];
        });
      } else if (campo.tipo === 'numero') {
        columnas.push(c(campo.nombre, 'numero', 11));
        celdas.push((e) => [typeof valor(e) === 'number' ? (valor(e) as number) : null]);
      } else if (campo.tipo === 'fecha') {
        columnas.push(c(campo.nombre, 'fecha', 12));
        celdas.push((e) => [typeof valor(e) === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor(e) as string) ? (valor(e) as string) : null]);
      } else if (campo.tipo === 'siNo') {
        columnas.push(c(campo.nombre, 'texto', 8));
        celdas.push((e) => [valor(e) === true ? t('Sí') : t('No')]);
      } else {
        columnas.push(c(campo.nombre, campo.tipo === 'textoLargo' ? 'largo' : 'texto', campo.tipo === 'textoLargo' ? 36 : 18));
        celdas.push((e) => [typeof valor(e) === 'string' ? v(valor(e) as string) : null]);
      }
    }
    columnas.push(c(t('Notas'), 'largo', 36));
    celdas.push((e) => [v(e.notas)]);
    hojas.push({ nombre: lista.nombre, columnas, filas: suyos.map((e) => celdas.flatMap((f) => f(e))) });
  }

  const usados = new Set<string>();
  return hojas.map((h) => ({ ...h, nombre: nombreDeHoja(h.nombre, usados) }));
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const dos = (n: number) => String(n).padStart(2, '0');
/** "11/01/2027" */
function textoFecha(f: Fecha): string {
  const [y, m, d] = f.split('-');
  return `${d}/${m}/${y}`;
}
function textoFechaHora(d: Date): string {
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

/** "alba-en-japon-2026-11-17.xlsx" */
export function nombreDeArchivo(destino: string, hoy: Fecha, nombre = ''): string {
  const base = tituloDelViaje(destino, nombre)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${base || 'viaje'}-${hoy}.xlsx`;
}

/** Fecha AAAA-MM-DD → Date a medianoche UTC (Excel guarda fechas sin zona). */
export function fechaParaExcel(f: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : undefined;
}
