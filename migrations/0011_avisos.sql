-- Avisos en el móvil (Web Push) de las reservas que salen a la venta. Ver server/avisos.ts.

-- 0 = no recordar cada día después de la venta; NULL o 1 = sí (lo de siempre, también para móviles sin actualizar).
ALTER TABLE reservas ADD COLUMN recordar INTEGER;

-- Móviles a los que avisar (no se sincroniza: lo escribe /api/avisos). id = resumen del endpoint.
CREATE TABLE suscripciones (
  id        TEXT PRIMARY KEY NOT NULL,
  endpoint  TEXT NOT NULL UNIQUE,
  p256dh    TEXT NOT NULL,
  auth      TEXT NOT NULL,
  -- Zona horaria del móvil (IANA) y hora de los avisos ("HH:MM") en esa zona.
  zona      TEXT NOT NULL,
  hora      TEXT NOT NULL DEFAULT '10:00',
  idioma    TEXT NOT NULL DEFAULT 'es',
  -- 1 = recordatorio diario de lo que sigue sin comprar después de la venta.
  diarios   INTEGER NOT NULL DEFAULT 1,
  creada    INTEGER NOT NULL,
  actualizada INTEGER NOT NULL
);

-- Avisos ya mandados (para no repetirlos). Se borran los de hace más de 60 días.
CREATE TABLE avisos_enviados (
  clave    TEXT PRIMARY KEY NOT NULL,
  enviado  INTEGER NOT NULL
);
