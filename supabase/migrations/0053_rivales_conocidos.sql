-- Rivales conocidos, etapa 4 de docs/plan-link-rival.md. Va después de la 0050
-- y la 0051.
--
--   * A un grupo con el que ya están vinculados no hace falta mandarle un link:
--     se lo invita al partido y les llega la notificación. Lo aceptan igual que
--     con el link (aceptar_invitacion_rival, 0050) o dicen que no pueden.
--   * Mientras esa invitación espera respuesta, el link del partido solo sirve
--     para ese grupo.
--   * Los jugadores que no son admin proponen un partido con el rival escrito a
--     mano o elegido de la lista, sin el link de desafío del otro grupo.

-- ─────────────────────────────────────────────────────────────────────────
-- Esquema
-- ─────────────────────────────────────────────────────────────────────────
alter table public.invitaciones_rival
  -- El grupo al que se le avisó directo (null = va solo por link).
  add column if not exists grupo_destino_id uuid references public.grupos (id) on delete set null,
  add column if not exists invitada_en timestamptz,
  -- Dijeron que no pueden. El partido sigue como contra un rival escrito a mano.
  add column if not exists rechazada_en timestamptz;

create index if not exists invitaciones_rival_destino
  on public.invitaciones_rival (grupo_destino_id) where grupo_destino_id is not null;

-- Cada aviso que se mandó, para los límites por día. Va aparte porque la
-- invitación se borra con el partido, y crearlo de nuevo saltearía el límite.
create table if not exists public.avisos_a_rivales (
  id bigint generated always as identity primary key,
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  rival_grupo_id uuid not null references public.grupos (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists avisos_a_rivales_grupo on public.avisos_a_rivales (grupo_id, created_at);

-- Sin políticas: solo la usan las funciones de abajo.
alter table public.avisos_a_rivales enable row level security;

-- Las propuestas nuevas dicen contra quién con el nombre (y el grupo, si es uno
-- conocido). Las que ya estaban siguen con el código del link de desafío.
alter table public.propuestas_desafio alter column codigo drop not null;
alter table public.propuestas_desafio
  add column if not exists rival_nombre text check (char_length(rival_nombre) between 1 and 80),
  add column if not exists rival_grupo_id uuid references public.grupos (id) on delete set null;

alter table public.propuestas_desafio drop constraint if exists propuestas_desafio_con_rival;
alter table public.propuestas_desafio add constraint propuestas_desafio_con_rival
  check (codigo is not null or rival_nombre is not null);

create unique index if not exists propuestas_desafio_una_pendiente_por_nombre
  on public.propuestas_desafio (grupo_id, autor_id, lower(rival_nombre))
  where estado = 'pendiente' and codigo is null;

-- ─────────────────────────────────────────────────────────────────────────
-- Con quiénes ya jugaron
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.es_rival_conocido(p_grupo_id uuid, p_rival_grupo_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select p_grupo_id <> p_rival_grupo_id
    and exists (select 1 from public.grupos where id = p_rival_grupo_id and eliminado_en is null)
    and exists (
      select 1 from public.desafios d
      where d.estado in ('aceptado', 'suspendido')
        and least(d.grupo_desafiante_id, d.grupo_desafiado_id) = least(p_grupo_id, p_rival_grupo_id)
        and greatest(d.grupo_desafiante_id, d.grupo_desafiado_id) = greatest(p_grupo_id, p_rival_grupo_id)
    );
$$;

-- Los grupos a los que se puede invitar directo, del más reciente al más viejo.
create or replace function public.get_rivales_conocidos(p_grupo_id uuid)
returns table (
  id uuid,
  nombre text,
  logo_url text,
  -- Cómo los tenían escritos antes de vincularlos.
  otros_nombres text[]
)
language sql
security definer
stable
set search_path = public
as $$
  select g.id, g.nombre, g.logo_url,
    coalesce((
      select array_agg(distinct i.rival_original)
      from public.invitaciones_rival i
      where i.grupo_id = p_grupo_id and i.aceptada_por_grupo_id = g.id and i.rival_original is not null
    ), '{}')
  from (
    select case when d.grupo_desafiante_id = p_grupo_id then d.grupo_desafiado_id else d.grupo_desafiante_id end as rival,
      max(d.fecha) as ultima
    from public.desafios d
    where d.estado in ('aceptado', 'suspendido')
      and (d.grupo_desafiante_id = p_grupo_id or d.grupo_desafiado_id = p_grupo_id)
    group by 1
  ) r
  join public.grupos g on g.id = r.rival and g.eliminado_en is null
  where public.es_miembro(p_grupo_id)
  order by r.ultima desc, g.nombre;
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- Invitar, retirar y decir que no
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.invitar_grupo_rival(p_partido_id uuid, p_rival_grupo_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  pa public.partidos;
  i public.invitaciones_rival;
  v_rival public.grupos;
begin
  select * into pa from public.partidos where id = p_partido_id for update;
  if pa.id is null or not public.es_admin_grupo(pa.grupo_id) then
    raise exception 'Solo el admin puede invitar a otro grupo.';
  end if;
  if pa.desafio_id is not null then
    raise exception 'Este partido ya está confirmado con otro grupo.';
  end if;
  if pa.cancelado_en is not null then
    raise exception 'El partido está cancelado.';
  end if;
  if pa.nombre_equipo is not null or public.partido_es_interno(pa.id) then
    raise exception 'Ese partido lo juegan entre ustedes.';
  end if;
  if pa.jugado or pa.fecha < public.hoy_argentina() then
    raise exception 'Ese partido ya pasó.';
  end if;
  -- Solo a los que ya jugaron o aceptaron jugar con ellos: a cualquier otro, por link.
  if not public.es_rival_conocido(pa.grupo_id, p_rival_grupo_id) then
    raise exception 'Todavía no jugaron contra ese grupo: mandales el link.';
  end if;
  select * into v_rival from public.grupos where id = p_rival_grupo_id;

  select * into i from public.invitaciones_rival where partido_id = p_partido_id for update;
  if i.grupo_destino_id is not null and i.rechazada_en is null then
    raise exception 'Ya hay un grupo avisado de este partido. Falta que responda.';
  end if;

  if (select count(*) from public.avisos_a_rivales
      where grupo_id = pa.grupo_id and rival_grupo_id = p_rival_grupo_id
        and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Ya les mandaron varias invitaciones a % hoy. Probá mañana.', v_rival.nombre;
  end if;
  if (select count(*) from public.avisos_a_rivales
      where grupo_id = pa.grupo_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Ya mandaron muchas invitaciones hoy. Probá mañana.';
  end if;

  insert into public.invitaciones_rival (partido_id, grupo_id, grupo_destino_id, invitada_en)
  values (p_partido_id, pa.grupo_id, p_rival_grupo_id, now())
  on conflict (partido_id) do update
  set grupo_destino_id = excluded.grupo_destino_id, invitada_en = excluded.invitada_en,
      rechazada_en = null, descartada_en = null;
  insert into public.avisos_a_rivales (grupo_id, rival_grupo_id) values (pa.grupo_id, p_rival_grupo_id);
  update public.partidos set rival = v_rival.nombre where id = p_partido_id;
end;
$$;

-- No era ese grupo, o el partido cambió de rival. Devuelve a quién se le había
-- avisado, si todavía no había respondido.
create or replace function public.retirar_invitacion_rival(p_partido_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  i public.invitaciones_rival;
begin
  perform 1 from public.partidos where id = p_partido_id for update;
  select * into i from public.invitaciones_rival where partido_id = p_partido_id for update;
  if i.partido_id is null or i.grupo_destino_id is null then
    return null;
  end if;
  if not public.es_admin_grupo(i.grupo_id) then
    raise exception 'Solo el admin puede retirar la invitación.';
  end if;
  if i.aceptada_en is not null then
    raise exception 'Ya aceptaron el partido. Actualizá la página.';
  end if;
  update public.invitaciones_rival
  set grupo_destino_id = null, invitada_en = null, rechazada_en = null
  where partido_id = p_partido_id;
  return case when i.rechazada_en is null then i.grupo_destino_id end;
end;
$$;

create or replace function public.rechazar_invitacion_rival(p_partido_id uuid, p_grupo_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  i public.invitaciones_rival;
begin
  if not public.es_admin_grupo(p_grupo_id) then
    raise exception 'Solo un admin del grupo puede responder.';
  end if;
  perform 1 from public.partidos where id = p_partido_id for update;
  select * into i from public.invitaciones_rival where partido_id = p_partido_id for update;
  if i.partido_id is null
    or i.grupo_destino_id is distinct from p_grupo_id
    or i.rechazada_en is not null
    or i.aceptada_en is not null then
    raise exception 'Esta invitación ya no espera respuesta. Actualizá la página.';
  end if;
  update public.invitaciones_rival set rechazada_en = now() where partido_id = p_partido_id;
end;
$$;

-- Las que esperan la respuesta de este grupo. Si ya se cargó el resultado, va
-- desde su lado. A las dos semanas de pasada la fecha sin resultado, no insiste.
create or replace function public.get_invitaciones_recibidas(p_grupo_id uuid)
returns table (
  partido_id uuid,
  codigo text,
  rival_id uuid,
  rival_nombre text,
  rival_logo_url text,
  fecha date,
  hora time,
  lugar text,
  jugado boolean,
  mios int,
  suyos int
)
language sql
security definer
stable
set search_path = public
as $$
  select pa.id, pa.codigo_rival, g.id, g.nombre, g.logo_url, pa.fecha, pa.hora, pa.lugar, pa.jugado,
    case when pa.jugado then m.suyos end, case when pa.jugado then m.mios end
  from public.invitaciones_rival i
  join public.partidos pa on pa.id = i.partido_id
  join public.grupos g on g.id = i.grupo_id and g.eliminado_en is null
  cross join lateral public.marcador_de_partido(pa.id) m
  where public.es_admin_grupo(p_grupo_id)
    and i.grupo_destino_id = p_grupo_id
    and i.rechazada_en is null
    and pa.desafio_id is null
    and pa.cancelado_en is null
    and pa.nombre_equipo is null
    and not public.partido_es_interno(pa.id)
    and (pa.jugado or pa.fecha >= public.hoy_argentina() - 14)
  order by pa.fecha, pa.hora nulls last, pa.id;
$$;

-- El link de un partido con un grupo avisado es solo para ese grupo, hasta que
-- responda. Lo cuida un trigger y no aceptar_invitacion_rival, que es larga y
-- no cambia en nada más.
create or replace function public.cuidar_invitacion_dirigida()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.aceptada_por_grupo_id is not null
    and new.aceptada_por_grupo_id is distinct from old.aceptada_por_grupo_id
    and old.grupo_destino_id is not null
    and old.rechazada_en is null
    and new.aceptada_por_grupo_id <> old.grupo_destino_id then
    raise exception 'Este partido es para otro grupo.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_cuidar_invitacion_dirigida on public.invitaciones_rival;
create trigger trg_cuidar_invitacion_dirigida
  before update on public.invitaciones_rival
  for each row execute procedure public.cuidar_invitacion_dirigida();

-- ─────────────────────────────────────────────────────────────────────────
-- Cambios en lo que ya estaba
-- ─────────────────────────────────────────────────────────────────────────
-- Igual que en 0050, y además se olvida de a quién se le había avisado: si no,
-- al separarlos les volvería a aparecer la invitación.
create or replace function public.separar_partidos_del_link(p_invitacion public.invitaciones_rival)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.partidos
  set desafio_id = null,
      rival = coalesce(p_invitacion.rival_original, rival),
      -- El link que se usó deja de servir: si lo tenía otro grupo, que no lo vuelva a tomar.
      codigo_rival = public.generar_codigo_invitacion()
  where id = p_invitacion.partido_id;

  if p_invitacion.rival_original_aceptante is null then
    delete from public.partidos
    where desafio_id = p_invitacion.desafio_id and id <> p_invitacion.partido_id and not jugado;
  end if;
  update public.partidos
  set desafio_id = null, rival = coalesce(p_invitacion.rival_original_aceptante, rival)
  where desafio_id = p_invitacion.desafio_id and id <> p_invitacion.partido_id;

  update public.invitaciones_rival
  set enviada_en = null, abierta_en = null, aceptada_en = null, aceptada_por = null,
      aceptada_por_grupo_id = null, grupo_nuevo = false, desafio_id = null,
      rival_original = null, rival_original_aceptante = null,
      grupo_destino_id = null, invitada_en = null, rechazada_en = null
  where partido_id = p_invitacion.partido_id;
end;
$$;

-- Igual que en 0051, y además no cuenta uno que ya espera a un grupo avisado:
-- lo responde desde la invitación.
create or replace function public.es_partido_viejo(p_partido_id uuid, p_grupo_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.partidos pa
    where pa.id = p_partido_id and pa.grupo_id = p_grupo_id and pa.jugado
      and pa.desafio_id is null and pa.nombre_equipo is null
      and not public.partido_es_interno(pa.id)
      and not exists (
        select 1 from public.invitaciones_rival i
        where i.partido_id = pa.id and i.grupo_destino_id is not null and i.rechazada_en is null
      )
  );
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- Permisos
-- ─────────────────────────────────────────────────────────────────────────
revoke execute on function public.es_rival_conocido(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.cuidar_invitacion_dirigida() from public, anon, authenticated;
revoke execute on function public.get_rivales_conocidos(uuid) from public, anon;
revoke execute on function public.invitar_grupo_rival(uuid, uuid) from public, anon;
revoke execute on function public.retirar_invitacion_rival(uuid) from public, anon;
revoke execute on function public.rechazar_invitacion_rival(uuid, uuid) from public, anon;
revoke execute on function public.get_invitaciones_recibidas(uuid) from public, anon;
grant execute on function public.get_rivales_conocidos(uuid) to authenticated;
grant execute on function public.invitar_grupo_rival(uuid, uuid) to authenticated;
grant execute on function public.retirar_invitacion_rival(uuid) to authenticated;
grant execute on function public.rechazar_invitacion_rival(uuid, uuid) to authenticated;
grant execute on function public.get_invitaciones_recibidas(uuid) to authenticated;
