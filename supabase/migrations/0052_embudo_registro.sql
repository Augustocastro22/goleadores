-- De dónde llega la gente y cuántos terminan creando la cuenta (para /metricas).
--
-- Son contadores por día, origen y paso: no se guarda quién fue, ni IP, ni
-- ningún identificador. Los pasos son:
--   visita   → abrió la portada (goleadores.ar)
--   registro → abrió la pantalla de crear cuenta
--   cuenta   → creó la cuenta
-- El origen lo decide el servidor (ver src/lib/embudo.ts).

create table if not exists public.embudo_diario (
  dia date not null,
  origen text not null check (char_length(origen) between 1 and 40),
  paso text not null check (paso in ('visita', 'registro', 'cuenta')),
  cantidad integer not null default 0,
  primary key (dia, origen, paso)
);

-- Sin políticas: nadie la lee ni la escribe por la API. Solo la service role.
alter table public.embudo_diario enable row level security;

create or replace function public.sumar_embudo(p_origen text, p_paso text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.embudo_diario (dia, origen, paso, cantidad)
  values ((now() at time zone 'America/Argentina/Buenos_Aires')::date, p_origen, p_paso, 1)
  on conflict (dia, origen, paso) do update set cantidad = embudo_diario.cantidad + 1;
$$;

revoke execute on function public.sumar_embudo(text, text) from public, anon, authenticated;
grant execute on function public.sumar_embudo(text, text) to service_role;
