-- ─────────────────────────────────────────────────────────────────────────
-- Propuestas de desafío: un jugador que no es admin tiene el link de
-- desafío de otro grupo y propone jugarles (fecha, hora y lugar). No le llega
-- nada al otro grupo: le llega a los admins del suyo, que la aprueban (con la
-- fecha, hora y lugar que quieran; ahí recién se manda el desafío, con
-- crear_desafio y la sesión del admin) o la rechazan.
-- Ver src/lib/actions/propuestas-desafio.ts.
--
-- Se guarda el código del otro grupo, no su id: si el otro grupo renueva el
-- link, la propuesta deja de servir (igual que el link).
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.propuestas_desafio (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  autor_id uuid not null references public.profiles (id) on delete cascade,
  codigo text not null check (char_length(codigo) between 4 and 64),
  fecha date not null,
  hora time,
  lugar text not null check (char_length(lugar) between 1 and 120),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  created_at timestamptz not null default now(),
  resuelta_por uuid references public.profiles (id) on delete set null,
  resuelta_en timestamptz,
  desafio_id uuid references public.desafios (id) on delete set null
);

-- Una pendiente por jugador y rival.
create unique index if not exists propuestas_desafio_una_pendiente
  on public.propuestas_desafio (grupo_id, autor_id, codigo)
  where estado = 'pendiente';

create index if not exists propuestas_desafio_grupo_pendientes
  on public.propuestas_desafio (grupo_id)
  where estado = 'pendiente';

alter table public.propuestas_desafio enable row level security;

-- Cada uno ve las suyas; los admins, todas las del grupo.
drop policy if exists "propuestas_desafio_select" on public.propuestas_desafio;
create policy "propuestas_desafio_select"
  on public.propuestas_desafio for select
  to authenticated
  using (autor_id = auth.uid() or public.es_admin_grupo(grupo_id));

-- Cualquier miembro, con a lo sumo 3 pendientes a la vez (para que no se
-- llene de avisos a los admins).
drop policy if exists "propuestas_desafio_insert" on public.propuestas_desafio;
create policy "propuestas_desafio_insert"
  on public.propuestas_desafio for insert
  to authenticated
  with check (
    autor_id = auth.uid()
    and estado = 'pendiente'
    and resuelta_por is null
    and desafio_id is null
    and public.es_miembro(grupo_id)
    and (
      select count(*) from public.propuestas_desafio p
      where p.grupo_id = propuestas_desafio.grupo_id
        and p.autor_id = auth.uid()
        and p.estado = 'pendiente'
    ) < 3
  );

-- La resuelven los admins del grupo.
drop policy if exists "propuestas_desafio_update" on public.propuestas_desafio;
create policy "propuestas_desafio_update"
  on public.propuestas_desafio for update
  to authenticated
  using (public.es_admin_grupo(grupo_id))
  with check (public.es_admin_grupo(grupo_id));

-- Quien la mandó puede retirarla mientras está pendiente.
drop policy if exists "propuestas_desafio_delete" on public.propuestas_desafio;
create policy "propuestas_desafio_delete"
  on public.propuestas_desafio for delete
  to authenticated
  using ((autor_id = auth.uid() and estado = 'pendiente') or public.es_admin_grupo(grupo_id));
