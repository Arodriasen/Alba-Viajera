import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { avisosAlDia } from './infrastructure/avisos';
import { TirarParaSincronizar, useMensaje, useRestaurarScroll } from './ui/componentes/gestos';
import { BuscarPage } from './ui/paginas/BuscarPage';
import { useCompletarCiudades } from './ui/completarCiudades';

import { useAlba, useTitulo } from './ui/AlbaViajera';
import { Cargando } from './ui/componentes/comunes';
import { Icono, type NombreIcono } from './ui/componentes/Icono';
import { CamposListaPage, EditarElementoPage, ListaPage } from './ui/paginas/ListasPage';
import { archivosDe } from '@/domain/listas';
import { NuevoViajePage, ViajesPage } from './ui/paginas/ViajesPage';
import { AjusteSeccionPage, AjustesPage } from './ui/paginas/AjustesPage';
import { AlbumPage } from './ui/paginas/AlbumPage';
import { DiarioPage } from './ui/paginas/DiarioPage';
import { AlojamientoPage, AlojamientosPage, EditarAlojamientoPage } from './ui/paginas/AlojamientosPage';
import { ConversorPage } from './ui/paginas/ConversorPage';
import { EditarConsejosPage } from './ui/paginas/ConsejosPage';
import { EditarGastoPage, EditarPresupuestoPage, GastosPage } from './ui/paginas/GastosPage';
import { HoyPage } from './ui/paginas/HoyPage';
import { MasPage } from './ui/paginas/MasPage';
import { TaxFreePage } from './ui/paginas/TaxFreePage';
import { TiempoPage } from './ui/paginas/TiempoPage';
import { EditarFrasePage, FrasesPage } from './ui/paginas/FrasesPage';
import { AvisosPage } from './ui/paginas/AvisosPage';
import { EditarAtraccionPage, ParquePage } from './ui/paginas/ParquesPage';
import { EditarReservaPage, ReservasPage } from './ui/paginas/ReservasPage';
import { EditarTrayectoPage } from './ui/paginas/TrayectoPage';
import { DiaPage, EditarDiaPage, ViajePage } from './ui/paginas/ViajePage';
import { t, tx } from '@/domain/i18n';

const PESTANAS: { ruta: string; texto: string; icono: NombreIcono }[] = [
  { ruta: '/hoy', texto: tx('Hoy'), icono: 'sol' },
  { ruta: '/viaje', texto: tx('Viaje'), icono: 'calendario' },
  { ruta: '/hotel', texto: tx('Hotel'), icono: 'cama' },
  { ruta: '/mas', texto: tx('Más'), icono: 'mas_opciones' },
];

/** Pantallas a las que se llega desde "Más" (con ellas abiertas, "Más" sale marcada). */
const DE_MAS = ['/mas', '/reserva', '/gasto', '/presupuesto', '/taxfree', '/parque', '/atraccion', '/album', '/diario', '/ajustes', '/tiempo', '/avisos', '/frase', '/lista', '/elemento'];
/** La barra se ve en las pantallas principales (no en los formularios). */
const conPestanas = (ruta: string) =>
  ['/hoy', '/viaje', '/hotel', '/mas', '/reservas', '/gastos', '/taxfree', '/album', '/diario', '/tiempo', '/avisos'].includes(ruta) || /^\/dia\/[\d-]+$/.test(ruta) || /^\/parque\/\w+$/.test(ruta) || /^\/frases\/\w+$/.test(ruta) || /^\/lista\/[\w-]+$/.test(ruta);
const activa = (p: string, ruta: string) =>
  p === '/hoy' ? ruta === '/hoy' : p === '/viaje' ? ruta === '/viaje' || ruta.startsWith('/dia/') : p === '/hotel' ? ruta.startsWith('/hotel') || ruta.startsWith('/alojamiento') : DE_MAS.some((d) => ruta.startsWith(d));

/** Fuera de un viaje: la lista y el alta. */
const FUERA = ['/', '/nuevo-viaje'];

export default function App() {
  const { pathname } = useLocation();
  const { listaViajes, viajeId, viaje, fotos, config, version, sincronizarAhora } = useAlba();
  const mostrar = useMensaje();
  // Al volver atrás, cada pantalla queda donde se dejó.
  useRestaurarScroll();
  // Las ciudades sin prefectura la buscan y la guardan (para las alertas de Japón).
  useCompletarCiudades();
  const dentro = !FUERA.includes(pathname);
  useTitulo(dentro);
  // Avisos: si ha cambiado la zona horaria (al llegar a Japón) o el idioma, se le dice al servidor. Se repite al cambiar de idioma.
  useEffect(() => {
    avisosAlDia().catch(() => undefined);
  }, []);
  // Los archivos de los apartados (QR, tarjetas de embarque…) se guardan en el móvil en cuanto llegan, para verlos sin conexión.
  useEffect(() => {
    const t = setTimeout(() => {
      void viaje
        .elementos()
        .then((es) => fotos.precargar(es.flatMap((e) => {
          const l = config.listas.find((x) => x.id === e.lista);
          return l ? archivosDe(e, l) : [];
        })))
        .catch(() => undefined);
    }, 3000);
    return () => clearTimeout(t);
  }, [viaje, fotos, config, version]);
  if (dentro && !listaViajes) return <Cargando />;
  // El viaje abierto ya no existe (borrado aquí o en el otro móvil): a la lista.
  if (dentro && !listaViajes!.some((v) => v.id === viajeId)) return <Navigate to="/" replace />;
  return (
    <div className="app">
      <TirarParaSincronizar
        alSoltar={() => {
          sincronizarAhora();
          mostrar({ texto: t('Sincronizando…') });
        }}
      />
      <Routes>
        <Route path="/" element={<ViajesPage />} />
        <Route path="/nuevo-viaje" element={<NuevoViajePage />} />
        <Route path="/hoy" element={<HoyPage />} />
        <Route path="/lista/:id" element={<ListaPage />} />
        <Route path="/lista/:lista/nuevo" element={<EditarElementoPage />} />
        <Route path="/lista/:id/campos" element={<CamposListaPage />} />
        <Route path="/elemento/:id" element={<EditarElementoPage />} />
        <Route path="/viaje" element={<ViajePage />} />
        <Route path="/album" element={<AlbumPage />} />
        <Route path="/diario" element={<DiarioPage />} />
        <Route path="/ajustes" element={<AjustesPage />} />
        <Route path="/ajustes/:seccion" element={<AjusteSeccionPage />} />
        <Route path="/gastos" element={<GastosPage />} />
        <Route path="/presupuesto" element={<EditarPresupuestoPage />} />
        <Route path="/gasto/nuevo" element={<EditarGastoPage />} />
        <Route path="/gasto/:id" element={<EditarGastoPage />} />
        <Route path="/taxfree" element={<TaxFreePage />} />
        <Route path="/conversor" element={<ConversorPage />} />
        <Route path="/consejos/:tipo" element={<EditarConsejosPage />} />
        <Route path="/tiempo" element={<TiempoPage />} />
        <Route path="/avisos" element={<AvisosPage />} />
        <Route path="/frases/:categoria" element={<FrasesPage />} />
        <Route path="/frase/nueva" element={<EditarFrasePage />} />
        <Route path="/frase/:id" element={<EditarFrasePage />} />
        <Route path="/parque/:id" element={<ParquePage />} />
        <Route path="/atraccion/nueva" element={<EditarAtraccionPage />} />
        <Route path="/atraccion/:id" element={<EditarAtraccionPage />} />
        <Route path="/dia/:fecha" element={<DiaPage />} />
        <Route path="/dia/:fecha/editar" element={<EditarDiaPage />} />
        <Route path="/trayecto/nuevo" element={<EditarTrayectoPage />} />
        <Route path="/trayecto/:id" element={<EditarTrayectoPage />} />
        <Route path="/hotel" element={<AlojamientosPage />} />
        <Route path="/dormir" element={<Navigate to="/hotel" replace />} />
        <Route path="/mas" element={<MasPage />} />
        <Route path="/buscar" element={<BuscarPage />} />
        <Route path="/alojamiento/nuevo" element={<EditarAlojamientoPage />} />
        <Route path="/alojamiento/:id" element={<AlojamientoPage />} />
        <Route path="/alojamiento/:id/editar" element={<EditarAlojamientoPage />} />
        <Route path="/reservas" element={<ReservasPage />} />
        <Route path="/reserva/nueva" element={<EditarReservaPage />} />
        <Route path="/reserva/:id" element={<EditarReservaPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {conPestanas(pathname) && (
        <nav className="pestanas">
          {PESTANAS.map((p) => (
            <Link key={p.ruta} to={p.ruta} className={activa(p.ruta, pathname) ? 'activa' : ''} aria-current={activa(p.ruta, pathname) ? 'page' : undefined}>
              <Icono nombre={p.icono} />
              {t(p.texto)}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
