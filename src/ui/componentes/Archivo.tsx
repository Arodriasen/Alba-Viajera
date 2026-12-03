import { useEffect, useRef, useState, type ChangeEvent } from 'react';

import { t } from '@/domain/i18n';
import { esPdf } from '@/infrastructure/fotos/FotosDelDia';

import { useUrlFoto, VisorFoto } from './FotoDelDia';
import { Icono } from './Icono';

/** Abre un archivo: la foto a pantalla completa; el PDF, en el visor del móvil. */
export function useAbrirArchivo(titulo: string) {
  const [foto, setFoto] = useState<string>();
  const abrir = (nombre: string, url: string | undefined) => {
    if (!url) return;
    if (esPdf(nombre)) window.open(url, '_blank', 'noopener');
    else setFoto(url);
  };
  const visor = foto ? <VisorFoto url={foto} titulo={titulo} alCerrar={() => setFoto(undefined)} /> : null;
  return { abrir, visor };
}

/** Botón pequeño para abrir el archivo de un elemento desde la lista (el QR de la entrada, en la puerta). */
export function BotonArchivo({ nombre, titulo }: { nombre: string; titulo: string }) {
  const url = useUrlFoto(nombre);
  const { abrir, visor } = useAbrirArchivo(titulo);
  return (
    <>
      <button
        type="button"
        className="accion-foto"
        disabled={!url}
        aria-label={t('Abrir el archivo de {titulo}', { titulo })}
        onClick={(e) => {
          e.preventDefault();
          abrir(nombre, url);
        }}
      >
        <Icono nombre={esPdf(nombre) ? 'recibo' : 'galeria'} tamano={20} />
      </button>
      {visor}
    </>
  );
}

/**
 * Un campo «Foto o documento» del formulario de un elemento: hacer una foto, subir una foto o un PDF, verlo, cambiarlo
 * o quitarlo. Nada se guarda hasta pulsar Guardar (`nuevo` es lo elegido ahora; `null` = quitado).
 */
export function CampoArchivo({
  etiqueta,
  guardado,
  nuevo,
  titulo,
  alCambiar,
}: {
  etiqueta: string;
  guardado?: string;
  nuevo: Blob | null | undefined;
  titulo: string;
  alCambiar: (b: Blob | null) => void;
}) {
  const camara = useRef<HTMLInputElement>(null);
  const subir = useRef<HTMLInputElement>(null);
  const urlGuardado = useUrlFoto(nuevo === undefined ? guardado : undefined);
  const [previa, setPrevia] = useState<string>();
  useEffect(() => {
    if (!nuevo) return setPrevia(undefined);
    const u = URL.createObjectURL(nuevo);
    setPrevia(u);
    return () => URL.revokeObjectURL(u);
  }, [nuevo]);
  const { abrir, visor } = useAbrirArchivo(titulo);

  const nombre = nuevo ? (nuevo.type === 'application/pdf' ? 'nuevo.pdf' : 'nuevo.jpg') : nuevo === null ? undefined : guardado;
  const url = nuevo ? previa : urlGuardado;
  const pdf = nombre ? esPdf(nombre) : false;

  const alElegir = (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (archivo) alCambiar(archivo);
  };

  return (
    <div className={`tarjeta ${nombre ? 'foto-compacta' : 'foto-vacia'}`}>
      <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={alElegir} />
      <input ref={subir} type="file" accept="image/*,application/pdf" hidden onChange={alElegir} />
      {!nombre ? (
        <>
          <p className="etiqueta">{etiqueta}</p>
          <div className="botones">
            <button type="button" className="boton claro pequeno" onClick={() => camara.current?.click()}>
              <Icono nombre="camara" tamano={18} />{t('Hacer foto')}</button>
            <button type="button" className="boton claro pequeno" onClick={() => subir.current?.click()}>
              <Icono nombre="galeria" tamano={18} />{t('Subir foto o PDF')}</button>
          </div>
        </>
      ) : (
        <div className="fila-foto">
          <button type="button" className="miniatura-foto" onClick={() => abrir(nombre, url)} aria-label={t('Ver {etiqueta}', { etiqueta })}>
            {pdf ? <Icono nombre="recibo" tamano={26} /> : url && <img src={url} alt={etiqueta} />}
          </button>
          <span className="negrita" style={{ flex: 1 }}>
            {etiqueta}
            <span className="muy-pequeno secundario" style={{ display: 'block', fontWeight: 400 }}>
              {nuevo ? t('Se guarda al pulsar Guardar') : pdf ? t('PDF · toca para abrirlo') : t('Toca para verla en grande')}
            </span>
          </span>
          <button type="button" className="accion-foto" onClick={() => subir.current?.click()} aria-label={t('Cambiarlo')}>
            <Icono nombre="galeria" tamano={20} />
          </button>
          <button type="button" className="accion-foto peligro" aria-label={t('Quitar {etiqueta}', { etiqueta })} onClick={() => alCambiar(null)}>
            <Icono nombre="papelera" tamano={20} />
          </button>
        </div>
      )}
      {visor}
    </div>
  );
}
