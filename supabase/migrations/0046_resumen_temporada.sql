-- Resumen de temporada ("tu 2026", ver src/lib/resumen.ts y /resumen).
--
-- 1) get_ganadores_periodo: quién ganó MVP y Peor en cada partido de un
--    grupo entre dos fechas. Los votos son privados, así que el resumen no
--    puede contarlos: usa esto, con la misma regla que get_ranking_votos
--    (0040): el más votado; un empate lo define el desempate y, si no se
--    definió, ganan todos los empatados solo si son 3 o menos.
-- 2) jugadores_del_periodo: quiénes jugaron algún partido entre dos fechas
--    (a esos les llega la notificación del día que sale). Solo service role.
-- 3) resumen_avisos: de qué año ya se mandó esa notificación, para no
--    mandarla dos veces si el cron corre de nuevo.

-- ─────────────────────────────────────────────────────────────────────────
-- 1) Ganadores de las votaciones de un período
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.get_ganadores_periodo(p_grupo_id uuid, p_desde date, p_hasta date)
returns table (
  partido_id uuid,
  tipo public.voto_tipo,
  jugador_id uuid
)
language sql
security definer
stable
set search_path = public
as $$
  with cerrados as (
    select pa.id
    from public.partidos pa
    where pa.grupo_id = p_grupo_id
      and pa.jugado
      and pa.fecha between p_desde and p_hasta
      and public.votacion_cerrada(pa.id)
  ),
  conteo as (
    select v.partido_id, v.tipo, v.jugador_votado_id, count(*) as votos
    from public.votos v
    where v.partido_id in (select id from cerrados)
    group by v.partido_id, v.tipo, v.jugador_votado_id
  ),
  maximos as (
    select c.partido_id, c.tipo, max(c.votos) as max_votos
    from conteo c
    group by c.partido_id, c.tipo
  ),
  empatados as (
    select c.partido_id, c.tipo, count(*) as cantidad
    from conteo c
    join maximos m on m.partido_id = c.partido_id and m.tipo = c.tipo and m.max_votos = c.votos
    group by c.partido_id, c.tipo
  ),
  desempatados as (
    select d.partido_id, d.tipo, d.ganador_id
    from public.desempates d
    where d.resuelto and d.ganador_id is not null
      and d.partido_id in (select id from cerrados)
  )
  select c.partido_id, c.tipo, c.jugador_votado_id
  from conteo c
  join maximos m on m.partido_id = c.partido_id and m.tipo = c.tipo and m.max_votos = c.votos
  join empatados e on e.partido_id = c.partido_id and e.tipo = c.tipo
  where public.es_miembro(p_grupo_id)
    -- Empate sin definir: ganan todos solo si son 3 o menos.
    and e.cantidad <= 3
    and not exists (
      select 1 from desempatados d where d.partido_id = c.partido_id and d.tipo = c.tipo
    )
    -- Empate que todavía se está definiendo: sin ganador hasta que se defina.
    and not exists (
      select 1 from public.desempates dp
      where dp.partido_id = c.partido_id and dp.tipo = c.tipo and not dp.resuelto
    )
  union all
  select d.partido_id, d.tipo, d.ganador_id
  from desempatados d
  where public.es_miembro(p_grupo_id);
$$;

revoke execute on function public.get_ganadores_periodo(uuid, date, date) from public, anon;
grant execute on function public.get_ganadores_periodo(uuid, date, date) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────
-- 2) Quiénes jugaron en un período (para la notificación; solo service role)
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.jugadores_del_periodo(p_desde date, p_hasta date)
returns table (jugador_id uuid)
language sql
security definer
stable
set search_path = public
as $$
  select distinct pj.jugador_id
  from public.partido_jugadores pj
  join public.partidos pa on pa.id = pj.partido_id
  where pa.jugado and pa.fecha between p_desde and p_hasta;
$$;

revoke execute on function public.jugadores_del_periodo(date, date) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────
-- 3) Notificación del resumen ya mandada
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.resumen_avisos (
  anio smallint primary key,
  enviado_en timestamptz not null default now()
);

-- Sin políticas: solo la usa el cron, con la service role.
alter table public.resumen_avisos enable row level security;
