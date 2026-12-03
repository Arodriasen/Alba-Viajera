-- Apartados libres: cada lista define sus campos en los ajustes del viaje; lo de cada elemento va aquí.
-- valores      JSON {id de campo: valor} (texto, número, sí/no, {importe, moneda}; un archivo = nombre en la tabla fotos)
-- aviso        para los avisos del móvil: instante ISO (con hora) o 'AAAA-MM-DD' (sin hora) del campo de fecha con «avisar»
-- aviso_diario 1 = recordar cada día después de esa fecha hasta marcarlo como hecho
ALTER TABLE elementos ADD COLUMN valores TEXT;
ALTER TABLE elementos ADD COLUMN aviso TEXT;
ALTER TABLE elementos ADD COLUMN aviso_diario INTEGER;
