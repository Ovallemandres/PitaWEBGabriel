-- Ejecutar una vez en el proyecto Supabase configurado en tariffs.js.
-- Crear el usuario administrador en Authentication > Users y asignar su UUID
-- con el INSERT comentado al final. Un único administrador por sitio.
begin;
create table if not exists public.plexus_tariff_admin (
  id smallint primary key default 1 check (id = 1),
  user_id uuid not null unique references auth.users(id) on delete cascade
);
create table if not exists public.plexus_tariffs (
  id smallint primary key check (id = 1),
  under3 numeric(9,2) not null check (under3 > 0 and under3 <> 'NaN'::numeric),
  under5 numeric(9,2) not null check (under5 > 0 and under5 <> 'NaN'::numeric),
  under10 numeric(9,2) not null check (under10 > 0 and under10 <> 'NaN'::numeric),
  from10 numeric(9,2) not null check (from10 > 0 and from10 <> 'NaN'::numeric),
  version bigint not null default 1
);
insert into public.plexus_tariffs (id,under3,under5,under10,from10)
values (1,710,690,670,650) on conflict (id) do nothing;
alter table public.plexus_tariffs enable row level security;
alter table public.plexus_tariff_admin enable row level security;
revoke all on public.plexus_tariffs,public.plexus_tariff_admin from public,anon,authenticated;
grant select on public.plexus_tariffs to anon,authenticated;
grant select on public.plexus_tariff_admin to authenticated;
grant update (under3,under5,under10,from10) on public.plexus_tariffs to authenticated;
drop policy if exists read_rates on public.plexus_tariffs;
create policy read_rates on public.plexus_tariffs for select to anon,authenticated using (true);
drop policy if exists own_admin on public.plexus_tariff_admin;
create policy own_admin on public.plexus_tariff_admin for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists publish_rates on public.plexus_tariffs;
create policy publish_rates on public.plexus_tariffs for update to authenticated
using (exists (select 1 from public.plexus_tariff_admin where user_id=(select auth.uid())))
with check (exists (select 1 from public.plexus_tariff_admin where user_id=(select auth.uid())));
create or replace function public.plexus_rate_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  return new;
end;
$$;
drop trigger if exists plexus_rate_revision on public.plexus_tariffs;
create trigger plexus_rate_revision before update on public.plexus_tariffs
for each row execute function public.plexus_rate_version();
commit;
-- Ejecutar con el UUID real mediante una cuenta administradora de Supabase:
-- insert into public.plexus_tariff_admin (user_id) values ('UUID')
-- on conflict (id) do update set user_id=excluded.user_id;
