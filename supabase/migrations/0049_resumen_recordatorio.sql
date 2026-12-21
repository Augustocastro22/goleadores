-- Recordatorio del resumen de temporada: a los dos días de la salida, una
-- notificación a los que jugaron en el año y todavía no entraron a la app
-- (ver src/lib/resumen-aviso.ts). recordatorio_en marca que ya se mandó, para
-- no mandarlo dos veces si el cron corre de nuevo.

alter table public.resumen_avisos add column if not exists recordatorio_en timestamptz;
