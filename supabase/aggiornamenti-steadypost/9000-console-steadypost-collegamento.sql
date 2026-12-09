-- Console SteadyPost: dove il pannello tiene il collegamento al Supabase di SteadyPost (una sola riga). Solo gli amministratori.
create table if not exists public.steadypost_collegamento (
  id int primary key default 1 check (id = 1),
  url text not null,
  chiave text not null,          -- chiave PUBBLICA (anon/publishable), mai la service_role
  collegato_il timestamptz not null default now()
);
alter table public.steadypost_collegamento enable row level security;
drop policy if exists steadypost_collegamento_staff on public.steadypost_collegamento;
create policy steadypost_collegamento_staff on public.steadypost_collegamento
  for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'));
revoke all on public.steadypost_collegamento from anon;
grant select, insert, update on public.steadypost_collegamento to authenticated;
