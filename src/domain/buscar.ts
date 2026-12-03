/** Buscar en todo el viaje (TypeScript puro): sin distinguir mayúsculas ni acentos, todas las palabras tienen que estar. */

/** "Atracción  Ñandú" → "atraccion nandu". */
export const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** ¿Están todas las palabras de la consulta en alguno de los textos (juntos)? */
export function coincide(consulta: string, textos: (string | undefined)[]): boolean {
  const palabras = normalizar(consulta).split(' ').filter(Boolean);
  if (!palabras.length) return false;
  const todo = normalizar(textos.filter(Boolean).join(' '));
  return palabras.every((p) => todo.includes(p));
}

/** El trozo de texto donde está la primera palabra, para enseñarlo debajo del resultado. */
export function fragmento(consulta: string, textos: (string | undefined)[], largo = 60): string | undefined {
  const primera = normalizar(consulta).split(' ')[0];
  if (!primera) return undefined;
  for (const t of textos) {
    if (!t) continue;
    const i = normalizar(t).indexOf(primera);
    if (i < 0) continue;
    const desde = Math.max(0, i - 20);
    return (desde > 0 ? '…' : '') + t.slice(desde, desde + largo).trim() + (desde + largo < t.length ? '…' : '');
  }
  return undefined;
}
