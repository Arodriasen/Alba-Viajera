-- Alertas de Japón (terremotos, tsunamis y alertas serias de la JMA) con la app cerrada, durante el viaje.
-- 1 = este móvil las quiere (por defecto sí). Ver server/alertas.ts.
ALTER TABLE suscripciones ADD COLUMN alertas INTEGER NOT NULL DEFAULT 1;
