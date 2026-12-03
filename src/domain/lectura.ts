/** Ayudas para leer JSON guardado sin fiarse de él: lo que no valga se cambia por el valor por defecto. */

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^\d{2}:\d{2}$/;

export const fecha = (v: unknown, def: string) => (typeof v === 'string' && FECHA.test(v) ? v : def);
export const hora = (v: unknown, def: string) => (typeof v === 'string' && HORA.test(v) ? v : def);
export const texto = (v: unknown, def: string) => (typeof v === 'string' ? v : def);
/** Un objeto cualquiera (lo que no lo sea, vacío). */
export const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
