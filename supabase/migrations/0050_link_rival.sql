-- Link para el rival, etapa 2 de docs/plan-link-rival.md: el admin carga un
-- partido contra un rival escrito a mano y le manda /rival/<codigo>. Un admin
-- del otro equipo lo acepta con su grupo (o crea uno) y el partido queda
-- vinculado entre los dos con un desafío ya aceptado, así que desde ahí todo
-- sigue como en los desafíos (0022 a 0030).
--
--   * Cada partido tiene su código desde que existe. No hace falta crear nada
--     para compartirlo: el menú de compartir del iPhone solo se abre si es
--     justo después del toque.
--   * invitaciones_rival guarda qué pasó con ese link: si se mandó, si se
--     abrió, si dijeron "No mandar" y quién lo aceptó.
--   * Si el partido ya tenía resultado, quien acepta lo confirma o da el suyo:
--     si coincide queda verificado y si no, sin verificar, cada uno con el que
--     cargó. Al que acepta no se le crea un partido (sería uno incompleto).
--   * Deshacer: "no son ellos" (el que invitó, antes del resultado) o
--     desvincular uno que ya estaba jugado (cualquiera de los dos).
--   * Cancelar un partido que vino por un link ya no borra el que alguien había
--     cargado por su cuenta: solo el que se creó al aceptar.

-- ─────────────────────────────────────────────────────────────────────────
-- Esquema
-- ─────────────────────────────────────────────────────────────────────────
-- El default es volátil: cada partido que ya existe recibe un código propio.
alter table public.partidos
  add column if not exists codigo_rival text not null default public.generar_codigo_invitacion();

create unique index if not exists partidos_codigo_rival on public.partidos (codigo_rival);

-- El partido ya estaba jugado cuando se vinculó (se puede desvincular).
alter table public.desafios
  add column if not exists vinculado boolean not null default false;

create table if not exists public.invitaciones_rival (
  -- El partido del que invita: una fila por partido.
  partido_id uuid primary key references public.partidos (id) on delete cascade,
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  -- Cuándo se mandó por primera vez y desde dónde (para /metricas).
  enviada_en timestamptz,
  origen text check (origen in ('programar', 'resultado', 'historial')),
  descartada_en timestamptz,
  abierta_en timestamptz,
  aceptada_en timestamptz,
  aceptada_por uuid references public.profiles (id) on delete set null,
  aceptada_por_grupo_id uuid references public.grupos (id) on delete set null,
  -- Quien aceptó creó el grupo después de que existiera el partido.
  grupo_nuevo boolean not null default false,
  desafio_id uuid references public.desafios (id) on delete set null,
  -- Los nombres escritos a mano, para volver atrás. El del que acepta solo si
  -- ya había cargado ese mismo partido (null = se le creó, o no tiene).
  rival_original text,
  rival_original_aceptante text,
  created_at timestamptz not null default now()
);

create index if not exists invitaciones_rival_desafio on public.invitaciones_rival (desafio_id);
create index if not exists invitaciones_rival_grupo on public.invitaciones_rival (grupo_id);

alter table public.invitaciones_rival enable row level security;

-- Los admins del grupo que invita. Se escribe solo con las funciones de abajo.
drop policy if exists "invitaciones_rival_select_admin" on public.invitaciones_rival;
create policy "invitaciones_rival_select_admin"
  on public.invitaciones_rival for select
  to authenticated
  using (public.es_admin_grupo(grupo_id));

-- ─────────────────────────────────────────────────────────────────────────
-- Mandar o no mandar
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.registrar_envio_rival(p_partido_id uuid, p_origen text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_grupo uuid;
begin
  select grupo_id into v_grupo from public.partidos where id = p_partido_id;
  if v_grupo is null or not public.es_admin_grupo(v_grupo) then
    raise exception 'Solo el admin puede mandarle el partido al rival.';
  end if;

  insert into public.invitaciones_rival (partido_id, grupo_id, enviada_en, origen)
  values (p_partido_id, v_grupo, now(), p_origen)
  on conflict (partido_id) do update
  set enviada_en = coalesce(invitaciones_rival.enviada_en, excluded.enviada_en),
      origen = coalesce(invitaciones_rival.origen, excluded.origen),
      descartada_en = null;
end;
$$;

create or replace function public.descartar_envio_rival(p_partido_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_grupo uuid;
begin
  select grupo_id into v_grupo from public.partidos where id = p_partido_id;
  if v_grupo is null or not public.es_admin_grupo(v_grupo) then
    raise exception 'Solo el admin puede hacer esto.';
  end if;

  insert into public.invitaciones_rival (partido_id, grupo_id, descartada_en)
  values (p_partido_id, v_grupo, now())
  on conflict (partido_id) do update set descartada_en = now();
end;
$$;

-- La primera vez que alguien de afuera abre el link. La llama el servidor con
-- la service role: quien lo abre puede no tener cuenta.
create or replace function public.registrar_apertura_rival(p_codigo text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.invitaciones_rival (partido_id, grupo_id, abierta_en)
  select id, grupo_id, now() from public.partidos where codigo_rival = p_codigo
  on conflict (partido_id) do update
  set abierta_en = coalesce(invitaciones_rival.abierta_en, excluded.abierta_en);
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- Aceptar
-- ─────────────────────────────────────────────────────────────────────────
-- El marcador de un partido visto desde su grupo.
create or replace function public.marcador_de_partido(p_partido_id uuid, out mios int, out suyos int)
language sql
security definer
stable
set search_path = public
as $$
  select
    pa.goles_otros + coalesce((
      select sum(pj.goles)::int from public.partido_jugadores pj
      where pj.partido_id = pa.id and pj.equipo = 1
    ), 0),
    pa.goles_rival
  from public.partidos pa
  where pa.id = p_partido_id;
$$;

-- Devuelve el partido de quien acepta (null si ya estaba jugado y no lo tenía
-- cargado). p_fecha, p_hora y p_lugar son los que vio en pantalla: si cambiaron
-- mientras tanto, no se acepta. p_mi_partido_id: el mismo partido, si ya lo
-- había cargado por su lado. p_otra_*: acepta, pero propone otra fecha.
create or replace function public.aceptar_invitacion_rival(
  p_codigo text,
  p_grupo_id uuid,
  p_fecha date,
  p_hora time,
  p_lugar text,
  p_mi_partido_id uuid default null,
  p_goles_mios int default null,
  p_goles_rival int default null,
  p_otra_fecha date default null,
  p_otra_hora time default null,
  p_otro_lugar text default null
)
returns table (desafio_id uuid, partido_id uuid)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  pa public.partidos;
  mio public.partidos;
  v_invita public.grupos;
  v_acepta public.grupos;
  v_desafio uuid;
  v_mi_partido uuid;
  -- Los dos marcadores, desde el que invita.
  v_a1 int; v_b1 int; v_a2 int; v_b2 int;
begin
  if not public.es_admin_grupo(p_grupo_id) then
    raise exception 'Solo un admin del grupo puede aceptar el partido.';
  end if;

  -- El lock evita que dos grupos lo acepten a la vez.
  select * into pa from public.partidos where codigo_rival = p_codigo for update;
  select * into v_invita from public.grupos where id = pa.grupo_id and eliminado_en is null;
  if pa.id is null or v_invita.id is null then
    raise exception 'Este link ya no sirve. Pediles uno nuevo.';
  end if;
  if pa.grupo_id = p_grupo_id then
    raise exception 'Es un partido de tu propio grupo: lo tiene que aceptar el rival.';
  end if;
  if pa.desafio_id is not null then
    raise exception 'Otro grupo ya aceptó este partido.';
  end if;
  if pa.cancelado_en is not null then
    raise exception 'Este partido se canceló.';
  end if;
  if pa.nombre_equipo is not null or public.partido_es_interno(pa.id) then
    raise exception 'Ese partido lo juegan entre ellos.';
  end if;
  if pa.fecha is distinct from p_fecha or pa.hora is distinct from p_hora or pa.lugar is distinct from p_lugar then
    raise exception 'El partido cambió mientras lo mirabas. Actualizá la página y revisalo.';
  end if;

  select * into v_acepta from public.grupos where id = p_grupo_id;

  if p_mi_partido_id is not null then
    select * into mio from public.partidos where id = p_mi_partido_id for update;
    if mio.id is null
      or mio.grupo_id <> p_grupo_id
      or mio.fecha <> pa.fecha
      or mio.jugado <> pa.jugado
      or mio.desafio_id is not null
      or mio.cancelado_en is not null
      or mio.nombre_equipo is not null
      or public.partido_es_interno(mio.id) then
      raise exception 'Ese partido no se puede unir con este. Actualizá la página.';
    end if;
  end if;

  if pa.jugado then
    select mios, suyos into v_a1, v_b1 from public.marcador_de_partido(pa.id);
    if mio.id is not null then
      select suyos, mios into v_a2, v_b2 from public.marcador_de_partido(mio.id);
    else
      v_a2 := p_goles_rival;
      v_b2 := p_goles_mios;
    end if;
    if v_a2 is null or v_b2 is null or v_a2 not between 0 and 99 or v_b2 not between 0 and 99 then
      raise exception 'Revisá los goles: números enteros de 0 a 99.';
    end if;
  elsif p_otra_fecha is not null then
    if p_otra_fecha < public.hoy_argentina() then
      raise exception 'La fecha que proponés ya pasó.';
    end if;
    if length(trim(coalesce(p_otro_lugar, ''))) not between 1 and 100 then
      raise exception 'Poné dónde se jugaría.';
    end if;
  end if;

  insert into public.desafios (
    grupo_desafiante_id, grupo_desafiado_id, nombre_desafiante, nombre_desafiado,
    fecha, hora, lugar, estado, creado_por, respondido_por, vinculado,
    resultado_estado, goles_desafiante, goles_desafiado,
    propuesta_fecha, propuesta_hora, propuesta_lugar, propuesta_por_grupo_id
  )
  values (
    v_invita.id, v_acepta.id, v_invita.nombre, v_acepta.nombre,
    pa.fecha, pa.hora, left(trim(pa.lugar), 100), 'aceptado', pa.created_by, auth.uid(), pa.jugado,
    case
      when not pa.jugado then 'sin_cargar'
      when v_a1 = v_a2 and v_b1 = v_b2 then 'verificado'
      else 'sin_verificar'
    end,
    case when pa.jugado and v_a1 = v_a2 and v_b1 = v_b2 then v_a1 end,
    case when pa.jugado and v_a1 = v_a2 and v_b1 = v_b2 then v_b1 end,
    -- Sin propuesta_vence_en: esta no se acepta sola a los 3 días, la manda un
    -- grupo que el que invitó quizás no conoce.
    case when not pa.jugado then p_otra_fecha end,
    case when not pa.jugado and p_otra_fecha is not null then p_otra_hora end,
    case when not pa.jugado and p_otra_fecha is not null then trim(p_otro_lugar) end,
    case when not pa.jugado and p_otra_fecha is not null then v_acepta.id end
  )
  returning id into v_desafio;

  -- Sin acuerdo queda guardada la versión de cada uno (get_desafios muestra la propia).
  if pa.jugado and (v_a1 <> v_a2 or v_b1 <> v_b2) then
    insert into public.desafio_resultados (
      desafio_id, propuesto_por_grupo_id, goles_desafiante, goles_desafiado, estado, creado_por
    )
    values
      (v_desafio, v_invita.id, v_a1, v_b1, 'cortada', pa.created_by),
      (v_desafio, v_acepta.id, v_a2, v_b2, 'cortada', auth.uid());
  end if;

  update public.partidos set desafio_id = v_desafio, rival = v_acepta.nombre where id = pa.id;

  -- En un desafío el marcador ya no se corrige: las sugerencias que lo cambiaban no van más.
  update public.sugerencias_goles
  set estado = 'rechazada'
  where estado = 'pendiente' and goles_equipo1 is not null and partido_id in (pa.id, mio.id);

  if mio.id is not null then
    update public.partidos
    set desafio_id = v_desafio, rival = v_invita.nombre, hora = pa.hora, lugar = pa.lugar
    where id = mio.id;
    v_mi_partido := mio.id;
  elsif not pa.jugado then
    insert into public.partidos (grupo_id, fecha, hora, lugar, rival, created_by, desafio_id)
    values (v_acepta.id, pa.fecha, pa.hora, pa.lugar, v_invita.nombre, auth.uid(), v_desafio)
    returning id into v_mi_partido;
  end if;

  insert into public.invitaciones_rival as i (
    partido_id, grupo_id, aceptada_en, aceptada_por, aceptada_por_grupo_id, grupo_nuevo,
    desafio_id, rival_original, rival_original_aceptante
  )
  values (
    pa.id, v_invita.id, now(), auth.uid(), v_acepta.id, v_acepta.created_at > pa.created_at,
    v_desafio, pa.rival, mio.rival
  )
  on conflict (partido_id) do update
  set aceptada_en = excluded.aceptada_en,
      aceptada_por = excluded.aceptada_por,
      aceptada_por_grupo_id = excluded.aceptada_por_grupo_id,
      grupo_nuevo = excluded.grupo_nuevo,
      desafio_id = excluded.desafio_id,
      rival_original = excluded.rival_original,
      rival_original_aceptante = excluded.rival_original_aceptante;

  return query select v_desafio, v_mi_partido;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- Volver atrás
-- ─────────────────────────────────────────────────────────────────────────
-- Separa los dos partidos de un link: el que alguien había cargado por su
-- cuenta recupera el nombre escrito a mano, el que se creó al aceptar se borra
-- (salvo que ya tenga resultado: queda como un partido común). Uso interno.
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
      rival_original = null, rival_original_aceptante = null
  where partido_id = p_invitacion.partido_id;
end;
$$;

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
end;
$$;

-- Cancelar (0024), con un cambio: si vino por un link, el partido que alguien
-- había cargado por su cuenta no se borra. Al que cancela le queda cancelado;
-- al otro le vuelve a ser contra el nombre escrito a mano, con su convocatoria.
create or replace function public.cancelar_desafio(
  p_desafio_id uuid,
  p_grupo_id uuid,
  p_estado_esperado text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.desafios;
  i public.invitaciones_rival;
  v_propio uuid;
begin
  select * into v from public.desafios where id = p_desafio_id for update;
  perform public.chequear_lado_desafio(v, p_grupo_id);
  if v.estado is distinct from p_estado_esperado then
    raise exception 'El desafío cambió mientras tanto (ahora está %). Actualizá la página.', v.estado;
  end if;
  if v.estado = 'pendiente' and p_grupo_id is distinct from v.grupo_desafiante_id then
    raise exception 'Para no aceptar un desafío, rechazalo.';
  end if;
  if v.estado not in ('pendiente', 'aceptado', 'suspendido') then
    raise exception 'Este desafío ya no se puede cancelar.';
  end if;
  if public.desafio_con_resultado(v) then
    raise exception 'Ya hay resultado cargado de este partido, no se puede cancelar.';
  end if;

  update public.desafios
  set estado = 'cancelado', cancelado_por_grupo_id = p_grupo_id,
      propuesta_fecha = null, propuesta_hora = null, propuesta_lugar = null,
      propuesta_por_grupo_id = null, propuesta_vence_en = null, updated_at = now()
  where id = p_desafio_id;

  select * into i from public.invitaciones_rival where desafio_id = p_desafio_id;
  if i.partido_id is not null then
    select id into v_propio from public.partidos where desafio_id = p_desafio_id and grupo_id = p_grupo_id;
    perform public.separar_partidos_del_link(i);
    -- Si el propio se había creado al aceptar ya no está, y esto no toca nada.
    update public.partidos set cancelado_en = now() where id = v_propio;
  else
    delete from public.partidos where desafio_id = p_desafio_id;
  end if;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- Permisos
-- ─────────────────────────────────────────────────────────────────────────
revoke execute on function public.registrar_envio_rival(uuid, text) from public, anon;
revoke execute on function public.descartar_envio_rival(uuid) from public, anon;
revoke execute on function public.registrar_apertura_rival(text) from public, anon, authenticated;
revoke execute on function public.marcador_de_partido(uuid) from public, anon, authenticated;
revoke execute on function public.aceptar_invitacion_rival(text, uuid, date, time, text, uuid, int, int, date, time, text) from public, anon;
revoke execute on function public.separar_partidos_del_link(public.invitaciones_rival) from public, anon, authenticated;
revoke execute on function public.desvincular_rival(uuid, uuid) from public, anon;
grant execute on function public.registrar_envio_rival(uuid, text) to authenticated;
grant execute on function public.descartar_envio_rival(uuid) to authenticated;
grant execute on function public.registrar_apertura_rival(text) to service_role;
grant execute on function public.aceptar_invitacion_rival(text, uuid, date, time, text, uuid, int, int, date, time, text) to authenticated;
grant execute on function public.desvincular_rival(uuid, uuid) to authenticated;
