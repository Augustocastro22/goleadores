-- ─────────────────────────────────────────────────────────────────────────
-- Eliminar grupo con 30 días para recuperarlo.
--
-- Un admin elimina el grupo (o lo deja el último miembro): no se borra, queda
-- marcado con eliminado_en. Desde ahí es invisible para todos: es_miembro y
-- es_admin_grupo dan false, así que todas las políticas y RPC que se basan
-- en ellas lo esconden sin tocar cada una. Los links de invitación y de
-- desafío se cambian, así que los viejos dejan de andar.
--
-- Durante 30 días cualquier admin del grupo lo ve en /grupos y lo restaura
-- (restaurar_grupo). Después, el cron diario lo borra de verdad (con el
-- borrado en cascada de siempre). Ver src/lib/actions/grupos.ts.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.grupos
  add column if not exists eliminado_en timestamptz,
  add column if not exists eliminado_por uuid references public.profiles (id) on delete set null;

create index if not exists grupos_eliminados on public.grupos (eliminado_en) where eliminado_en is not null;

-- Miembro de un grupo que no está eliminado.
create or replace function public.es_miembro(p_grupo_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.grupo_miembros m
    join public.grupos g on g.id = m.grupo_id
    where m.grupo_id = p_grupo_id and m.jugador_id = auth.uid() and g.eliminado_en is null
  );
$$;

create or replace function public.es_admin_grupo(p_grupo_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.grupo_miembros m
    join public.grupos g on g.id = m.grupo_id
    where m.grupo_id = p_grupo_id and m.jugador_id = auth.uid() and m.rol = 'admin' and g.eliminado_en is null
  );
$$;

-- ¿Puede eliminarlo / restaurarlo? Un admin, o el único miembro que queda.
create or replace function public.puede_eliminar_grupo(p_grupo_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.grupo_miembros m
    where m.grupo_id = p_grupo_id and m.jugador_id = auth.uid()
      and (
        m.rol = 'admin'
        or not exists (
          select 1 from public.grupo_miembros o
          where o.grupo_id = p_grupo_id and o.jugador_id <> auth.uid()
        )
      )
  );
$$;

create or replace function public.eliminar_grupo(p_grupo_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rival text;
begin
  if not public.puede_eliminar_grupo(p_grupo_id) then
    raise exception 'Solo un admin puede eliminar el grupo.';
  end if;
  if exists (select 1 from public.grupos where id = p_grupo_id and eliminado_en is not null) then
    raise exception 'El grupo ya está eliminado.';
  end if;

  -- Un desafío en curso afecta al otro grupo: primero hay que cancelarlo.
  select case when d.grupo_desafiante_id = p_grupo_id then d.nombre_desafiado else d.nombre_desafiante end
    into v_rival
  from public.desafios d
  where (d.grupo_desafiante_id = p_grupo_id or d.grupo_desafiado_id = p_grupo_id)
    and (
      d.estado in ('pendiente', 'suspendido')
      or (d.estado = 'aceptado' and d.fecha >= (now() at time zone 'America/Argentina/Buenos_Aires')::date)
    )
  limit 1;
  if v_rival is not null then
    raise exception 'Tienen un desafío en curso con %: cancelalo antes de eliminar el grupo.', v_rival;
  end if;

  update public.grupos
  set eliminado_en = now(),
      eliminado_por = auth.uid(),
      codigo_invitacion = public.generar_codigo_invitacion(),
      codigo_desafio = public.generar_codigo_invitacion()
  where id = p_grupo_id;
end;
$$;

create or replace function public.restaurar_grupo(p_grupo_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.puede_eliminar_grupo(p_grupo_id) then
    raise exception 'Solo un admin puede restaurar el grupo.';
  end if;
  update public.grupos
  set eliminado_en = null, eliminado_por = null
  where id = p_grupo_id and eliminado_en > now() - interval '30 days';
  if not found then
    raise exception 'El grupo ya no se puede restaurar.';
  end if;
end;
$$;

-- Los grupos eliminados que puede restaurar quien pregunta.
create or replace function public.get_grupos_eliminados()
returns table (id uuid, nombre text, logo_url text, eliminado_en timestamptz, eliminado_por_apodo text, dias_restantes int)
language sql
security definer
stable
set search_path = public
as $$
  select g.id, g.nombre, g.logo_url, g.eliminado_en, p.apodo,
    greatest(1, 30 - floor(extract(epoch from now() - g.eliminado_en) / 86400))::int
  from public.grupos g
  left join public.profiles p on p.id = g.eliminado_por
  where g.eliminado_en > now() - interval '30 days'
    and public.puede_eliminar_grupo(g.id)
  order by g.eliminado_en desc;
$$;

revoke execute on function public.puede_eliminar_grupo(uuid) from public, anon;
revoke execute on function public.eliminar_grupo(uuid) from public, anon;
revoke execute on function public.restaurar_grupo(uuid) from public, anon;
revoke execute on function public.get_grupos_eliminados() from public, anon;
grant execute on function public.puede_eliminar_grupo(uuid) to authenticated;
grant execute on function public.eliminar_grupo(uuid) to authenticated;
grant execute on function public.restaurar_grupo(uuid) to authenticated;
grant execute on function public.get_grupos_eliminados() to authenticated;
