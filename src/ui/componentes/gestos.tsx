import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

import { t, tn } from '@/domain/i18n';

import { Icono, type NombreIcono } from './Icono';

/*
 * Manejo cómodo con una mano: mensajes breves abajo (con «Deshacer»), filas que se deslizan, deslizar entre días,
 * tirar hacia abajo para sincronizar y volver al mismo sitio de una lista.
 */

// ───── Mensajes breves («Guardado ✓», «Borrado · Deshacer») ─────

interface Mensaje {
  id: number;
  texto: string;
  /** Si lo hay, sale el botón «Deshacer». */
  deshacer?: () => void | Promise<void>;
  /** Al desaparecer sin deshacer (p. ej. olvidar los archivos de lo borrado). */
  alCaducar?: () => void | Promise<void>;
}

type Mostrar = (m: Omit<Mensaje, 'id'> & { ms?: number }) => void;
const CtxMensajes = createContext<Mostrar>(() => undefined);

export function ProveedorMensajes({ children }: { children: ReactNode }) {
  const [actual, setActual] = useState<Mensaje>();
  const actualRef = useRef<Mensaje | undefined>(undefined);
  const reloj = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const cerrar = useCallback((caducar: boolean) => {
    const m = actualRef.current;
    clearTimeout(reloj.current);
    actualRef.current = undefined;
    setActual(undefined);
    if (m && caducar) void m.alCaducar?.();
  }, []);

  const mostrar = useCallback<Mostrar>(
    ({ ms, ...m }) => {
      // El anterior se da por bueno (ya no se puede deshacer).
      cerrar(true);
      const nuevo = { ...m, id: Date.now() };
      actualRef.current = nuevo;
      setActual(nuevo);
      reloj.current = setTimeout(() => cerrar(true), ms ?? (m.deshacer ? 6000 : 1800));
    },
    [cerrar],
  );

  // Si la app se cierra con un mensaje a la vista, lo pendiente se termina igualmente.
  useEffect(() => {
    const alSalir = () => cerrar(true);
    window.addEventListener('pagehide', alSalir);
    return () => window.removeEventListener('pagehide', alSalir);
  }, [cerrar]);

  return (
    <CtxMensajes.Provider value={mostrar}>
      {children}
      {actual && (
        <div key={actual.id} className="mensaje-breve" role="status" aria-live="polite">
          <span>{actual.texto}</span>
          {actual.deshacer && (
            <button
              type="button"
              onClick={() => {
                const m = actualRef.current;
                cerrar(false);
                void m?.deshacer?.();
              }}
            >
              {t('Deshacer')}
            </button>
          )}
        </div>
      )}
    </CtxMensajes.Provider>
  );
}

export const useMensaje = () => useContext(CtxMensajes);

/**
 * Borrar sin preguntar y ofrecer «Deshacer» unos segundos. `restaurar` vuelve a guardarlo tal cual; `despues` se hace solo si
 * no se deshace (olvidar sus fotos o archivos, que no se podrían recuperar).
 * Si tiene fotos o documentos (`archivos` > 0), ANTES pregunta: esos sí se pierden para siempre al pasar el plazo de deshacer.
 * Devuelve false si se cancela (no se ha borrado nada).
 */
export function useBorrarConDeshacer() {
  const mostrar = useMensaje();
  return useCallback(
    async (que: string, borrar: () => Promise<void>, restaurar: () => Promise<void>, despues?: () => Promise<void>, archivos = 0): Promise<boolean> => {
      if (
        archivos > 0 &&
        !window.confirm(
          tn(
            archivos,
            '{que} tiene 1 foto o documento. Se borrará para siempre, también en el otro móvil. ¿Borrar?',
            '{que} tiene {n} fotos o documentos. Se borrarán para siempre, también en el otro móvil. ¿Borrar?',
            { que },
          ),
        )
      )
        return false;
      await borrar();
      mostrar({ texto: t('Borrado: {que}', { que }), deshacer: restaurar, alCaducar: despues });
      return true;
    },
    [mostrar],
  );
}

// ───── Fila que se desliza ─────

export interface AccionDeslizar {
  texto: string;
  icono: NombreIcono;
  /** 'verde' (hecho) o 'rojo' (borrar). */
  tono: 'verde' | 'rojo';
  accion: () => void;
}

const UMBRAL = 80;

/**
 * Deslizar a la derecha (marcar hecho) o a la izquierda (borrar). El desplazamiento vertical sigue funcionando
 * (`touch-action: pan-y`); un toque normal abre la fila como siempre.
 */
export function Deslizable({ derecha, izquierda, children }: { derecha?: AccionDeslizar; izquierda?: AccionDeslizar; children: ReactNode }) {
  const inicio = useRef<{ x: number; y: number; modo?: 'h' | 'v' } | undefined>(undefined);
  const movido = useRef(false);
  const [dx, setDx] = useState(0);
  const [soltando, setSoltando] = useState(false);

  const alEmpezar = (e: TouchEvent) => {
    inicio.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    movido.current = false;
    setSoltando(false);
  };
  const alMover = (e: TouchEvent) => {
    const i = inicio.current;
    if (!i) return;
    const d = e.touches[0].clientX - i.x;
    const dy = e.touches[0].clientY - i.y;
    if (!i.modo) {
      if (Math.abs(d) > 10 && Math.abs(d) > Math.abs(dy) * 1.3) i.modo = 'h';
      else if (Math.abs(dy) > 10) i.modo = 'v';
    }
    if (i.modo !== 'h') return;
    movido.current = true;
    const permitido = (d > 0 && derecha) || (d < 0 && izquierda) ? d : 0;
    setDx(Math.max(-140, Math.min(140, permitido)));
  };
  const alSoltar = () => {
    const final = dx;
    inicio.current = undefined;
    setSoltando(true);
    setDx(0);
    if (final > UMBRAL) derecha?.accion();
    else if (final < -UMBRAL) izquierda?.accion();
  };

  const lado = dx > 0 ? derecha : dx < 0 ? izquierda : undefined;
  const listo = Math.abs(dx) > UMBRAL;
  return (
    <div className="deslizable">
      {lado && (
        <div className={`desliz-fondo ${lado.tono} ${dx > 0 ? 'izq' : 'der'} ${listo ? 'listo' : ''}`} aria-hidden="true">
          <Icono nombre={lado.icono} tamano={20} />
          <span>{lado.texto}</span>
        </div>
      )}
      <div
        className="desliz-contenido"
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: soltando ? 'transform 0.2s ease' : undefined }}
        onTouchStart={alEmpezar}
        onTouchMove={alMover}
        onTouchEnd={alSoltar}
        onTouchCancel={alSoltar}
        // Tras deslizar no se abre la fila.
        onClickCapture={(e) => {
          if (movido.current) {
            e.preventDefault();
            e.stopPropagation();
            movido.current = false;
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}

// ───── Deslizar entre páginas (días) ─────

/** Gesto lateral en toda la pantalla (no en lo que ya se desliza solo: filas, tiras de horas o fotos, opciones…). */
export function useDeslizarLateral(alSiguiente?: () => void, alAnterior?: () => void) {
  const inicio = useRef<{ x: number; y: number; t: number } | undefined>(undefined);
  return {
    onTouchStart: (e: TouchEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('.deslizable, .horas, .tira-fotos, .opciones, input, textarea, .parques-tarjetas, .frases-tarjetas')) {
        inicio.current = undefined;
        return;
      }
      inicio.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    },
    onTouchEnd: (e: TouchEvent) => {
      const i = inicio.current;
      inicio.current = undefined;
      if (!i) return;
      const dx = e.changedTouches[0].clientX - i.x;
      const dy = e.changedTouches[0].clientY - i.y;
      // Gesto claro: horizontal, largo y rápido.
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - i.t > 700) return;
      if (dx < 0) alSiguiente?.();
      else alAnterior?.();
    },
  };
}

// ───── Tirar hacia abajo para sincronizar ─────

/** En lo alto de la pantalla, tirar hacia abajo y soltar sincroniza ahora (la app instalada no tiene «recargar»). */
export function TirarParaSincronizar({ alSoltar }: { alSoltar: () => void }) {
  const [tirado, setTirado] = useState(0);
  const inicio = useRef<number | undefined>(undefined);
  const tiradoRef = useRef(0);
  useEffect(() => {
    const empezar = (e: globalThis.TouchEvent) => {
      const el = e.target as HTMLElement;
      inicio.current = window.scrollY <= 0 && !el.closest('.velo, textarea') ? e.touches[0].clientY : undefined;
    };
    const mover = (e: globalThis.TouchEvent) => {
      if (inicio.current === undefined) return;
      const d = e.touches[0].clientY - inicio.current;
      if (window.scrollY > 0 || d <= 0) {
        tiradoRef.current = 0;
        setTirado(0);
        return;
      }
      tiradoRef.current = Math.min(110, d * 0.5);
      setTirado(tiradoRef.current);
    };
    const soltar = () => {
      if (tiradoRef.current >= 60) alSoltar();
      inicio.current = undefined;
      tiradoRef.current = 0;
      setTirado(0);
    };
    window.addEventListener('touchstart', empezar, { passive: true });
    window.addEventListener('touchmove', mover, { passive: true });
    window.addEventListener('touchend', soltar);
    window.addEventListener('touchcancel', soltar);
    return () => {
      window.removeEventListener('touchstart', empezar);
      window.removeEventListener('touchmove', mover);
      window.removeEventListener('touchend', soltar);
      window.removeEventListener('touchcancel', soltar);
    };
  }, [alSoltar]);
  if (tirado < 8) return null;
  return (
    <div className={`tirar-sync ${tirado >= 60 ? 'listo' : ''}`} style={{ transform: `translate(-50%, ${tirado - 40}px)` }} aria-hidden="true">
      <Icono nombre="bajar" tamano={18} />
      {tirado >= 60 ? t('Suelta para sincronizar') : t('Tira para sincronizar')}
    </div>
  );
}

// ───── Volver al mismo sitio ─────

const CLAVE_SCROLL = 'scroll.posiciones';
function posiciones(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE_SCROLL) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

/**
 * Al volver atrás, la pantalla queda donde se dejó (la lista de atracciones, un apartado…); al ir a una nueva, arriba.
 * Como los datos llegan un poco después, se reintenta unos instantes hasta que la página es lo bastante alta.
 */
export function useRestaurarScroll() {
  const { key } = useLocation();
  const tipo = useNavigationType();
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  }, []);
  // Guardar la posición de esta pantalla mientras se usa.
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | undefined;
    const alDesplazar = () => {
      clearTimeout(espera);
      espera = setTimeout(() => {
        const p = posiciones();
        p[key] = window.scrollY;
        try {
          sessionStorage.setItem(CLAVE_SCROLL, JSON.stringify(p));
        } catch {
          // Sin almacenamiento: no pasa nada.
        }
      }, 120);
    };
    window.addEventListener('scroll', alDesplazar, { passive: true });
    return () => {
      clearTimeout(espera);
      window.removeEventListener('scroll', alDesplazar);
    };
  }, [key]);
  useLayoutEffect(() => {
    const objetivo = tipo === 'POP' ? (posiciones()[key] ?? 0) : 0;
    if (!objetivo) {
      window.scrollTo(0, 0);
      return;
    }
    let intentos = 0;
    let marco = 0;
    const probar = () => {
      window.scrollTo(0, objetivo);
      if (Math.abs(window.scrollY - objetivo) > 2 && intentos++ < 60) marco = requestAnimationFrame(probar);
    };
    probar();
    return () => cancelAnimationFrame(marco);
  }, [key, tipo]);
}
