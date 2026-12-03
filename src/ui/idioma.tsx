import { createContext, Fragment, useContext, useState, type ReactNode } from 'react';

import { detectarIdioma, IDIOMAS_APP, ponerIdioma, t, type Idioma } from '@/domain/i18n';

import { Opciones } from './componentes/formulario';

const CLAVE = 'idioma';

interface Contexto {
  idioma: Idioma;
  elegirIdioma: (i: Idioma) => void;
}
const Ctx = createContext<Contexto | null>(null);

function guardado(): string | null {
  try {
    return localStorage.getItem(CLAVE);
  } catch {
    return null;
  }
}

/**
 * El idioma de este móvil. Al cambiarlo se vuelve a pintar toda la pantalla (la `key`), así cada texto se pide de nuevo ya en el
 * idioma elegido. Va dentro del router: se queda en la misma página.
 */
export function ProveedorIdioma({ children }: { children: ReactNode }) {
  const [idioma, setIdioma] = useState<Idioma>(() => {
    const i = detectarIdioma(guardado(), navigator.language);
    ponerIdioma(i);
    document.documentElement.lang = i;
    return i;
  });
  const elegirIdioma = (i: Idioma) => {
    try {
      localStorage.setItem(CLAVE, i);
    } catch {
      // Sin almacenamiento: vale para esta vez.
    }
    ponerIdioma(i);
    document.documentElement.lang = i;
    setIdioma(i);
  };
  return (
    <Ctx.Provider value={{ idioma, elegirIdioma }}>
      <Fragment key={idioma}>{children}</Fragment>
    </Ctx.Provider>
  );
}

export function useIdioma(): Contexto {
  const c = useContext(Ctx);
  if (!c) throw new Error('Falta ProveedorIdioma');
  return c;
}

/** Tarjeta para cambiar de idioma (vale para este móvil, no para el viaje). */
export function SelectorIdioma() {
  const { idioma, elegirIdioma } = useIdioma();
  return (
    <section className="tarjeta">
      <p className="etiqueta">Idioma / Language</p>
      <Opciones<Idioma> valor={idioma} alCambiar={elegirIdioma} opciones={IDIOMAS_APP.map((i) => ({ valor: i.codigo, texto: i.nombre }))} />
      <p className="muy-pequeno secundario" style={{ margin: 0 }}>
        {t('Solo cambia este móvil.')}
      </p>
    </section>
  );
}
