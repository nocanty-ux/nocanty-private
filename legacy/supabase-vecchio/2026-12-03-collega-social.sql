-- Collegamento dei social dall'area privata: un biglietto monouso (5 minuti) porta l'amministratore
-- dal sito privato al sito pubblico, che apre l'accesso di Meta senza passare token nell'indirizzo.
create table if not exists nocanty_private.connect_tickets (
  token uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  provider text not null check (provider in ('meta','linkedin','x','tiktok')),
  expires_at timestamptz not null default now() + interval '5 minutes'
);
alter table nocanty_private.connect_tickets enable row level security;

create or replace function public.nocanty_private_connect_ticket(p_provider text)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid;
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  delete from nocanty_private.connect_tickets where expires_at < now();
  insert into nocanty_private.connect_tickets(admin_id, provider) values ((select auth.uid()), p_provider) returning token into v;
  return v;
end $$;

create or replace function public.nocanty_private_use_ticket(p_token uuid)
returns jsonb language sql security definer set search_path to '' as $$
  delete from nocanty_private.connect_tickets where token = p_token and expires_at > now()
  returning jsonb_build_object('admin_id', admin_id, 'provider', provider)
$$;

revoke all on function public.nocanty_private_connect_ticket(text) from public, anon;
grant execute on function public.nocanty_private_connect_ticket(text) to authenticated;
revoke all on function public.nocanty_private_use_ticket(uuid) from public, anon, authenticated;
grant execute on function public.nocanty_private_use_ticket(uuid) to service_role;
