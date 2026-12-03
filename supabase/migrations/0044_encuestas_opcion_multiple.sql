-- Encuestas de opción múltiple (como en WhatsApp): quien crea la encuesta
-- elige si se vota una sola opción o varias. El voto sigue siendo final:
-- en las de varias se marcan las opciones y se confirman todas juntas.
--
-- Antes la unicidad "un voto por jugador" la daba el unique
-- (encuesta_id, jugador_id). Con varias opciones eso ya no sirve, así que
-- votar pasa a hacerse solo por votar_encuesta(), que valida todo de una
-- (una sola opción si la encuesta no es múltiple, que no haya votado antes,
-- que las opciones sean de la encuesta) y las inserta en la misma
-- transacción. Se saca la policy de insert directo.

alter table public.encuestas
  add column if not exists multiple boolean not null default false;

alter table public.encuesta_votos
  drop constraint if exists encuesta_votos_encuesta_id_jugador_id_key;
alter table public.encuesta_votos
  drop constraint if exists encuesta_votos_encuesta_opcion_jugador_key;
alter table public.encuesta_votos
  add constraint encuesta_votos_encuesta_opcion_jugador_key unique (encuesta_id, opcion_id, jugador_id);

create index if not exists encuesta_votos_encuesta_jugador_idx
  on public.encuesta_votos (encuesta_id, jugador_id);

drop policy if exists "encuesta_votos_insert_own" on public.encuesta_votos;

create or replace function public.votar_encuesta(p_encuesta_id uuid, p_opcion_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_grupo uuid;
  v_multiple boolean;
  v_cierra timestamptz;
  v_opciones uuid[];
begin
  if v_uid is null then
    raise exception 'No autenticado.' using errcode = '42501';
  end if;

  select grupo_id, multiple, cierra_en into v_grupo, v_multiple, v_cierra
  from public.encuestas where id = p_encuesta_id;
  if not found or not public.es_miembro(v_grupo) then
    raise exception 'Encuesta no encontrada.' using errcode = 'P0002';
  end if;
  if v_cierra < now() then
    raise exception 'La encuesta ya cerró.' using errcode = '22023';
  end if;

  select array_agg(distinct o) into v_opciones
  from unnest(p_opcion_ids) as o
  where o is not null;
  if v_opciones is null then
    raise exception 'Elegí al menos una opción.' using errcode = '22023';
  end if;
  if not v_multiple and cardinality(v_opciones) > 1 then
    raise exception 'En esta encuesta se elige una sola opción.' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_opciones) as o
    where not exists (
      select 1 from public.encuesta_opciones eo
      where eo.id = o and eo.encuesta_id = p_encuesta_id
    )
  ) then
    raise exception 'Opción inválida.' using errcode = '22023';
  end if;

  -- Dos toques seguidos (o dos pestañas) no tienen que poder votar dos veces.
  perform pg_advisory_xact_lock(hashtextextended(p_encuesta_id::text || v_uid::text, 0));
  if exists (
    select 1 from public.encuesta_votos
    where encuesta_id = p_encuesta_id and jugador_id = v_uid
  ) then
    raise exception 'Ya votaste en esta encuesta.' using errcode = '23505';
  end if;

  insert into public.encuesta_votos (encuesta_id, opcion_id, jugador_id)
  select p_encuesta_id, o, v_uid from unnest(v_opciones) as o;
end;
$$;

revoke execute on function public.votar_encuesta(uuid, uuid[]) from public, anon;
grant execute on function public.votar_encuesta(uuid, uuid[]) to authenticated;

-- Resultados: además de los votos por opción, cuánta gente votó. En las de
-- varias opciones la suma de votos ya no es la cantidad de votantes, y eso
-- es lo que importa para el porcentaje y para cerrar cuando votó todo el
-- plantel. Cambia el tipo de retorno, así que hay que dropearla.
drop function if exists public.get_resultados_encuesta(uuid);
create function public.get_resultados_encuesta(p_encuesta_id uuid)
returns table (opcion_id uuid, votos bigint, votantes bigint)
language sql
security definer
stable
set search_path = public
as $$
  select
    eo.id as opcion_id,
    count(ev.id) as votos,
    (
      select count(distinct v.jugador_id)
      from public.encuesta_votos v
      where v.encuesta_id = p_encuesta_id
    ) as votantes
  from public.encuesta_opciones eo
  left join public.encuesta_votos ev on ev.opcion_id = eo.id
  where eo.encuesta_id = p_encuesta_id
    and public.es_miembro(public.grupo_de_encuesta(p_encuesta_id))
  group by eo.id;
$$;

grant execute on function public.get_resultados_encuesta(uuid) to authenticated;
