-- ─────────────────────────────────────────────────────────────────────────
-- Sugerencias de corrección de goles: un jugador que jugó el partido ve que
-- los goles o el resultado quedaron mal cargados y propone cómo deberían
-- quedar. No cambia nada: le llega al admin, que la acepta (se aplica a los
-- goles del partido) o la rechaza (ver src/lib/actions/sugerencias.ts).
--
-- Se guarda lo que propone completo (no la diferencia): los goles de cada
-- jugador y el resultado de cada equipo. Al revisarla, el admin ve la
-- diferencia contra cómo está el partido en ese momento.
--
-- Cada jugador tiene a lo sumo una pendiente por partido: si manda otra,
-- reemplaza a la anterior.
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.sugerencias_goles (
  id uuid primary key default gen_random_uuid(),
  partido_id uuid not null references public.partidos (id) on delete cascade,
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  autor_id uuid not null references public.profiles (id) on delete cascade,
  -- [{ "jugador_id": uuid, "goles": int }, ...]
  goles jsonb not null check (jsonb_typeof(goles) = 'array' and jsonb_array_length(goles) <= 60),
  -- El resultado que propone para cada equipo. Null en un desafío: ahí el
  -- resultado lo acuerdan los dos grupos y solo se corrige quién hizo los goles.
  goles_equipo1 smallint check (goles_equipo1 between 0 and 99),
  goles_equipo2 smallint check (goles_equipo2 between 0 and 99),
  comentario text check (char_length(comentario) <= 300),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aceptada', 'rechazada')),
  created_at timestamptz not null default now(),
  resuelta_por uuid references public.profiles (id) on delete set null,
  resuelta_en timestamptz
);

create unique index if not exists sugerencias_goles_una_pendiente
  on public.sugerencias_goles (partido_id, autor_id)
  where estado = 'pendiente';

create index if not exists sugerencias_goles_grupo_pendientes
  on public.sugerencias_goles (grupo_id)
  where estado = 'pendiente';

alter table public.sugerencias_goles enable row level security;

-- Cada uno ve las suyas; los admins, todas las del grupo.
drop policy if exists "sugerencias_goles_select" on public.sugerencias_goles;
create policy "sugerencias_goles_select"
  on public.sugerencias_goles for select
  to authenticated
  using (autor_id = auth.uid() or public.es_admin_grupo(grupo_id));

-- Solo quien jugó el partido, una vez cargado el resultado.
drop policy if exists "sugerencias_goles_insert" on public.sugerencias_goles;
create policy "sugerencias_goles_insert"
  on public.sugerencias_goles for insert
  to authenticated
  with check (
    autor_id = auth.uid()
    and estado = 'pendiente'
    and resuelta_por is null
    and exists (
      select 1
      from public.partidos p
      join public.partido_jugadores pj on pj.partido_id = p.id
      where p.id = sugerencias_goles.partido_id
        and p.grupo_id = sugerencias_goles.grupo_id
        and p.jugado
        and pj.jugador_id = auth.uid()
    )
  );

-- La resuelven los admins del grupo.
drop policy if exists "sugerencias_goles_update" on public.sugerencias_goles;
create policy "sugerencias_goles_update"
  on public.sugerencias_goles for update
  to authenticated
  using (public.es_admin_grupo(grupo_id))
  with check (public.es_admin_grupo(grupo_id));

-- Quien la mandó puede retirarla (o reemplazarla) mientras está pendiente.
drop policy if exists "sugerencias_goles_delete" on public.sugerencias_goles;
create policy "sugerencias_goles_delete"
  on public.sugerencias_goles for delete
  to authenticated
  using ((autor_id = auth.uid() and estado = 'pendiente') or public.es_admin_grupo(grupo_id));
