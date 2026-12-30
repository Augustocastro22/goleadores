-- Partidos viejos contra un rival, etapa 3 de docs/plan-link-rival.md. Va
-- después de la 0050.
--
-- El admin elige qué partidos ya jugados van con el link (o los suma después,
-- desde el historial). El rival los confirma uno por uno: confirmar uno es
-- aceptarlo con aceptar_invitacion_rival (0050), así que se vincula, queda
-- verificado o sin verificar y se separa igual que el partido de un link.
--
-- partidos_viejos_rival es solo lo que espera respuesta (o lo que ya dijeron
-- que no era de ellos): al confirmarlo, la fila se borra.

create table if not exists public.partidos_viejos_rival (
  -- El partido ya jugado, del grupo que lo cargó: espera a un solo rival.
  partido_id uuid primary key references public.partidos (id) on delete cascade,
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  -- Va con un link: lo responde el grupo que lo acepte. Si lo separan ("no son
  -- ellos"), vuelve a quedar esperando al que lo tome.
  invitacion_id uuid references public.invitaciones_rival (partido_id) on delete cascade,
  -- O a un rival con el que ya están vinculados.
  rival_grupo_id uuid references public.grupos (id) on delete cascade,
  -- "No fuimos nosotros": no se le vuelve a preguntar a ese grupo.
  rechazado_por_grupo_id uuid references public.grupos (id) on delete set null,
  propuesto_por uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists partidos_viejos_rival_invitacion on public.partidos_viejos_rival (invitacion_id);
create index if not exists partidos_viejos_rival_rival on public.partidos_viejos_rival (rival_grupo_id);
create index if not exists partidos_viejos_rival_grupo on public.partidos_viejos_rival (grupo_id);

alter table public.partidos_viejos_rival enable row level security;

-- Los admins del grupo que los mandó. El rival los ve con get_partidos_por_confirmar.
drop policy if exists "partidos_viejos_rival_select_admin" on public.partidos_viejos_rival;
create policy "partidos_viejos_rival_select_admin"
  on public.partidos_viejos_rival for select
  to authenticated
  using (public.es_admin_grupo(grupo_id));

-- Se vinculó al confirmar un partido viejo, no por mandar un link (para /metricas).
alter table public.invitaciones_rival
  add column if not exists viejo boolean not null default false;

-- El grupo que tiene que responder un partido viejo (null si nadie aceptó el link).
create or replace function public.destino_de_partido_viejo(v public.partidos_viejos_rival)
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(
    v.rival_grupo_id,
    (select i.aceptada_por_grupo_id from public.invitaciones_rival i where i.partido_id = v.invitacion_id)
  );
$$;

-- Si un partido se puede mandar a confirmar: jugado, contra un equipo de afuera y sin vincular.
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
  );
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- Elegirlos
-- ─────────────────────────────────────────────────────────────────────────
-- Los que van con el link de un partido: reemplaza la elección anterior. Los
-- que ya esperan la respuesta de otro grupo no se tocan.
create or replace function public.elegir_partidos_viejos(p_partido_id uuid, p_viejos uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_grupo uuid;
begin
  select grupo_id into v_grupo from public.partidos where id = p_partido_id and desafio_id is null;
  if v_grupo is null or not public.es_admin_grupo(v_grupo) then
    raise exception 'Solo el admin puede elegir qué partidos mandar.';
  end if;
  if cardinality(p_viejos) > 200 then
    raise exception 'Son demasiados partidos para mandar juntos.';
  end if;

  insert into public.invitaciones_rival (partido_id, grupo_id) values (p_partido_id, v_grupo)
  on conflict (partido_id) do nothing;

  delete from public.partidos_viejos_rival
  where invitacion_id = p_partido_id and partido_id <> all (p_viejos);

  insert into public.partidos_viejos_rival as v (partido_id, grupo_id, invitacion_id, propuesto_por)
  select id, v_grupo, p_partido_id, auth.uid()
  from unnest(p_viejos) as id
  where id <> p_partido_id and public.es_partido_viejo(id, v_grupo)
  on conflict (partido_id) do update
  set invitacion_id = excluded.invitacion_id, rival_grupo_id = null, propuesto_por = excluded.propuesto_por
  where public.destino_de_partido_viejo(v) is null
    or v.rechazado_por_grupo_id = public.destino_de_partido_viejo(v);
end;
$$;

-- Sumar más con un rival ya vinculado. Devuelve cuántos quedaron esperando.
create or replace function public.proponer_partidos_viejos(p_grupo_id uuid, p_rival_grupo_id uuid, p_viejos uuid[])
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cantidad int;
begin
  if not public.es_admin_grupo(p_grupo_id) then
    raise exception 'Solo el admin puede elegir qué partidos mandar.';
  end if;
  -- Solo a quien ya jugó o aceptó jugar con ellos: si no, sería una forma de molestar a cualquiera.
  if p_grupo_id = p_rival_grupo_id
    or not exists (select 1 from public.grupos where id = p_rival_grupo_id and eliminado_en is null)
    or not exists (
      select 1 from public.desafios d
      where d.estado in ('aceptado', 'suspendido')
        and least(d.grupo_desafiante_id, d.grupo_desafiado_id) = least(p_grupo_id, p_rival_grupo_id)
        and greatest(d.grupo_desafiante_id, d.grupo_desafiado_id) = greatest(p_grupo_id, p_rival_grupo_id)
    ) then
    raise exception 'Todavía no tienen ningún partido con ese grupo.';
  end if;
  if cardinality(p_viejos) > 200 then
    raise exception 'Son demasiados partidos para mandar juntos.';
  end if;

  insert into public.partidos_viejos_rival as v (partido_id, grupo_id, rival_grupo_id, propuesto_por)
  select id, p_grupo_id, p_rival_grupo_id, auth.uid()
  from unnest(p_viejos) as id
  where public.es_partido_viejo(id, p_grupo_id)
  on conflict (partido_id) do update
  set invitacion_id = null, rival_grupo_id = excluded.rival_grupo_id, propuesto_por = excluded.propuesto_por
  -- Ni a los que esperan otra respuesta, ni a los que este grupo ya dijo que no.
  where v.rechazado_por_grupo_id is distinct from excluded.rival_grupo_id
    and (
      public.destino_de_partido_viejo(v) is null
      or v.rechazado_por_grupo_id = public.destino_de_partido_viejo(v)
    );
  get diagnostics v_cantidad = row_count;
  if v_cantidad = 0 then
    raise exception 'Esos partidos ya se los mandaron o no se pueden sumar.';
  end if;
  return v_cantidad;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- Responderlos
-- ─────────────────────────────────────────────────────────────────────────
-- Los que esperan la respuesta de este grupo, con el marcador desde su lado.
create or replace function public.get_partidos_por_confirmar(p_grupo_id uuid)
returns table (
  partido_id uuid,
  rival_id uuid,
  rival_nombre text,
  rival_logo_url text,
  -- Cómo los tenían anotados a ellos.
  nos_dicen text,
  fecha date,
  hora time,
  lugar text,
  mios int,
  suyos int
)
language sql
security definer
stable
set search_path = public
as $$
  select pa.id, g.id, g.nombre, g.logo_url, pa.rival, pa.fecha, pa.hora, pa.lugar, m.suyos, m.mios
  from public.partidos_viejos_rival v
  join public.partidos pa on pa.id = v.partido_id
  join public.grupos g on g.id = v.grupo_id and g.eliminado_en is null
  cross join lateral public.marcador_de_partido(pa.id) m
  where public.es_admin_grupo(p_grupo_id)
    and public.destino_de_partido_viejo(v) = p_grupo_id
    and v.rechazado_por_grupo_id is distinct from p_grupo_id
    and public.es_partido_viejo(pa.id, pa.grupo_id)
  order by pa.fecha desc, pa.id;
$$;

-- p_fuimos false: no era contra ellos. Si no, el marcador visto por quien
-- responde, o su propio partido de ese día. p_visto_*: el marcador que vio en
-- pantalla; si lo cambiaron mientras tanto, tiene que mirarlo de nuevo.
create or replace function public.responder_partido_viejo(
  p_partido_id uuid,
  p_grupo_id uuid,
  p_fuimos boolean,
  p_visto_mios int default null,
  p_visto_suyos int default null,
  p_goles_mios int default null,
  p_goles_rival int default null,
  p_mi_partido_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.partidos_viejos_rival;
  pa public.partidos;
  m record;
begin
  if not public.es_admin_grupo(p_grupo_id) then
    raise exception 'Solo un admin del grupo puede responder.';
  end if;
  -- Primero el partido, como en aceptar_invitacion_rival.
  select * into pa from public.partidos where id = p_partido_id for update;
  select * into v from public.partidos_viejos_rival where partido_id = p_partido_id for update;
  if v.partido_id is null
    or public.destino_de_partido_viejo(v) is distinct from p_grupo_id
    or v.rechazado_por_grupo_id = p_grupo_id then
    raise exception 'Ese partido ya no espera respuesta. Actualizá la página.';
  end if;

  if not p_fuimos then
    update public.partidos_viejos_rival set rechazado_por_grupo_id = p_grupo_id where partido_id = p_partido_id;
    return;
  end if;

  select * into m from public.marcador_de_partido(p_partido_id);
  if m.suyos is distinct from p_visto_mios or m.mios is distinct from p_visto_suyos then
    raise exception 'El resultado cambió mientras lo mirabas. Actualizá la página y revisalo.';
  end if;
  perform public.aceptar_invitacion_rival(
    pa.codigo_rival, p_grupo_id, pa.fecha, pa.hora, pa.lugar, p_mi_partido_id, p_goles_mios, p_goles_rival
  );
  update public.invitaciones_rival set viejo = true where partido_id = p_partido_id;
  delete from public.partidos_viejos_rival where partido_id = p_partido_id;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- Después de vincularlos
-- ─────────────────────────────────────────────────────────────────────────
-- "Tenían razón": en uno que ya se había jugado y quedó sin verificar, toma el
-- resultado del otro grupo.
create or replace function public.tomar_version_rival(p_desafio_id uuid, p_grupo_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d public.desafios;
  r public.desafio_resultados;
begin
  select * into d from public.desafios where id = p_desafio_id for update;
  perform public.chequear_lado_desafio(d, p_grupo_id);
  if not d.vinculado or d.resultado_estado <> 'sin_verificar' then
    raise exception 'Este resultado ya no se puede cambiar. Actualizá la página.';
  end if;
  select * into r from public.desafio_resultados
  where desafio_id = p_desafio_id and propuesto_por_grupo_id <> p_grupo_id
  order by created_at desc
  limit 1;
  if r.id is null then
    raise exception 'El otro grupo no cargó su resultado.';
  end if;

  update public.desafio_resultados set estado = 'aceptada' where id = r.id;
  update public.desafios
  set resultado_estado = 'verificado', goles_desafiante = r.goles_desafiante, goles_desafiado = r.goles_desafiado,
      updated_at = now()
  where id = p_desafio_id;
  perform public.aplicar_marcador_desafio(p_desafio_id);
end;
$$;

-- Igual que en 0050, y además: si el que separa es el que lo había confirmado,
-- vale como "no fuimos nosotros" y no se le puede volver a mandar.
create or replace function public.desvincular_rival(p_desafio_id uuid, p_grupo_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d public.desafios;
  i public.invitaciones_rival;
begin
  select * into d from public.desafios where id = p_desafio_id for update;
  perform public.chequear_lado_desafio(d, p_grupo_id);
  select * into i from public.invitaciones_rival where desafio_id = p_desafio_id;
  if i.partido_id is null then
    raise exception 'Este partido no vino por un link: para que no se juegue, cancelá el desafío.';
  end if;
  if not d.vinculado then
    if p_grupo_id is distinct from d.grupo_desafiante_id then
      raise exception 'Si no lo van a jugar, cancelá el partido.';
    end if;
    if public.desafio_con_resultado(d) then
      raise exception 'Ya hay resultado cargado de este partido: no se puede separar.';
    end if;
  end if;

  perform public.separar_partidos_del_link(i);
  delete from public.desafios where id = p_desafio_id;

  if d.vinculado and p_grupo_id <> i.grupo_id then
    insert into public.partidos_viejos_rival (partido_id, grupo_id, rival_grupo_id, rechazado_por_grupo_id)
    values (i.partido_id, i.grupo_id, p_grupo_id, p_grupo_id)
    on conflict (partido_id) do update
    set invitacion_id = null, rival_grupo_id = excluded.rival_grupo_id,
        rechazado_por_grupo_id = excluded.rechazado_por_grupo_id;
  end if;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- Permisos
-- ─────────────────────────────────────────────────────────────────────────
revoke execute on function public.destino_de_partido_viejo(public.partidos_viejos_rival) from public, anon, authenticated;
revoke execute on function public.es_partido_viejo(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.elegir_partidos_viejos(uuid, uuid[]) from public, anon;
revoke execute on function public.proponer_partidos_viejos(uuid, uuid, uuid[]) from public, anon;
revoke execute on function public.get_partidos_por_confirmar(uuid) from public, anon;
revoke execute on function public.responder_partido_viejo(uuid, uuid, boolean, int, int, int, int, uuid) from public, anon;
revoke execute on function public.tomar_version_rival(uuid, uuid) from public, anon;
grant execute on function public.elegir_partidos_viejos(uuid, uuid[]) to authenticated;
grant execute on function public.proponer_partidos_viejos(uuid, uuid, uuid[]) to authenticated;
grant execute on function public.get_partidos_por_confirmar(uuid) to authenticated;
grant execute on function public.responder_partido_viejo(uuid, uuid, boolean, int, int, int, int, uuid) to authenticated;
grant execute on function public.tomar_version_rival(uuid, uuid) to authenticated;
