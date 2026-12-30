-- Etapa 5 de docs/plan-link-rival.md: cargar quiénes jugaron un partido que
-- mandó el rival, el recordatorio para mandar el resultado y cuántos rivales
-- sumó cada grupo (la insignia). Va después de la 0053.

-- Cuándo se le recordó al admin que le mande el resultado al rival: una sola
-- vez por partido (ver src/lib/recordatorio-rival.ts).
alter table public.invitaciones_rival
  add column if not exists recordada_en timestamptz;

-- El partido se creó con cargar_quienes_jugaron: si el resumen de la temporada
-- ya había salido, no lo cambia (ver alCorte en src/lib/resumen-calculo.ts).
alter table public.partidos
  add column if not exists cargado_de_vinculo boolean not null default false;

-- ─────────────────────────────────────────────────────────────────────────
-- Cargar quiénes jugaron
-- ─────────────────────────────────────────────────────────────────────────
-- Un partido que ya se había jugado queda solo en el historial del grupo que lo
-- confirmó. Con esto lo tiene también en Partidos, con sus goles y su
-- asistencia. El marcador es el del desafío (o la versión de este grupo, si
-- quedó sin verificar) y no se vota: puede ser de hace meses.
-- p_goles va en el mismo orden que p_jugadores.
create or replace function public.cargar_quienes_jugaron(
  p_desafio_id uuid,
  p_grupo_id uuid,
  p_jugadores uuid[],
  p_goles int[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  d public.desafios;
  v_partido uuid;
  v_rival text;
  v_mios int;
begin
  -- El lock evita que dos admins lo carguen a la vez.
  select * into d from public.desafios where id = p_desafio_id for update;
  perform public.chequear_lado_desafio(d, p_grupo_id);
  if not d.vinculado then
    raise exception 'Este partido se carga desde la página del partido.';
  end if;
  if exists (select 1 from public.partidos where desafio_id = p_desafio_id and grupo_id = p_grupo_id) then
    raise exception 'Este partido ya está cargado. Actualizá la página.';
  end if;

  if coalesce(cardinality(p_jugadores), 0) = 0 then
    raise exception 'Marcá quiénes jugaron.';
  end if;
  if cardinality(p_goles) is distinct from cardinality(p_jugadores)
    or exists (select 1 from unnest(p_goles) g where g is null or g not between 0 and 99) then
    raise exception 'Revisá los goles: números enteros de 0 a 99.';
  end if;
  if (select count(distinct j) from unnest(p_jugadores) j) <> cardinality(p_jugadores)
    or exists (select 1 from unnest(p_jugadores) j where not public.jugador_en_grupo(p_grupo_id, j)) then
    raise exception 'Hay jugadores que ya no están en el grupo. Actualizá la página.';
  end if;

  -- Su lado del marcador: el verificado, o la versión que cargó este grupo.
  if d.resultado_estado = 'verificado' then
    v_mios := case when p_grupo_id = d.grupo_desafiante_id then d.goles_desafiante else d.goles_desafiado end;
  else
    select case when p_grupo_id = d.grupo_desafiante_id then r.goles_desafiante else r.goles_desafiado end
    into v_mios
    from public.desafio_resultados r
    where r.desafio_id = p_desafio_id and r.propuesto_por_grupo_id = p_grupo_id
    order by r.created_at desc
    limit 1;
  end if;
  if (select sum(g) from unnest(p_goles) g) > coalesce(v_mios, 0) then
    raise exception 'Los goles de los jugadores suman más que el resultado (%).', coalesce(v_mios, 0);
  end if;

  v_rival := case when p_grupo_id = d.grupo_desafiante_id then d.nombre_desafiado else d.nombre_desafiante end;
  insert into public.partidos (
    grupo_id, fecha, hora, lugar, rival, created_by, desafio_id, jugado, cargado_de_vinculo,
    con_votacion, con_mvp, con_peor, votacion_abierta_notificada, votacion_cerrada_notificada
  )
  values (
    p_grupo_id, d.fecha, d.hora, d.lugar, v_rival, auth.uid(), p_desafio_id, true, true,
    false, false, false, true, true
  )
  returning id into v_partido;

  insert into public.partido_jugadores (partido_id, jugador_id, equipo, goles, respuesta)
  select v_partido, x.jugador, 1, x.goles, 'juega'
  from unnest(p_jugadores, p_goles) as x(jugador, goles);

  -- Pone el marcador: lo que no suman los jugadores va a "otros".
  perform public.aplicar_marcador_desafio(p_desafio_id);
  return v_partido;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- Rivales que sumó un grupo
-- ─────────────────────────────────────────────────────────────────────────
-- Los grupos que aceptaron un partido mandado por este, si fue lo primero que
-- los unió (al que los invitó a ellos no lo sumaron). La ven todos los
-- miembros: la invitación en sí, solo los admins.
create or replace function public.get_rivales_sumados(p_grupo_id uuid)
returns int
language sql
security definer
stable
set search_path = public
as $$
  select count(distinct i.aceptada_por_grupo_id)::int
  from public.invitaciones_rival i
  join public.desafios d on d.id = i.desafio_id
  where public.es_miembro(p_grupo_id)
    and i.grupo_id = p_grupo_id
    and d.estado in ('aceptado', 'suspendido')
    and not exists (
      select 1 from public.desafios x
      where x.id <> d.id
        and x.estado in ('aceptado', 'suspendido')
        and x.created_at < d.created_at
        and least(x.grupo_desafiante_id, x.grupo_desafiado_id) = least(d.grupo_desafiante_id, d.grupo_desafiado_id)
        and greatest(x.grupo_desafiante_id, x.grupo_desafiado_id) = greatest(d.grupo_desafiante_id, d.grupo_desafiado_id)
    );
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- Permisos
-- ─────────────────────────────────────────────────────────────────────────
revoke execute on function public.cargar_quienes_jugaron(uuid, uuid, uuid[], int[]) from public, anon;
revoke execute on function public.get_rivales_sumados(uuid) from public, anon;
grant execute on function public.cargar_quienes_jugaron(uuid, uuid, uuid[], int[]) to authenticated;
grant execute on function public.get_rivales_sumados(uuid) to authenticated;
