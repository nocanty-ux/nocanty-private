-- Nocanty — area privata React, Fase 1 del kit Pilota (fondamenta), adattata.
-- Staff in profiles (come Divorzio Facile); admin = profiles.role 'admin' oppure user_roles 'admin'.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, nome text, cognome text,
  role text not null default 'utente' check (role in ('admin','manager','utente')),
  permessi text[], avatar_url text, lingua text not null default 'it',
  ultimo_accesso timestamptz, created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
insert into public.profiles (id, email, nome, cognome, role)
select u.id, u.email, 'Antonio', 'Nocera', 'admin' from auth.users u
where exists (select 1 from public.user_roles r where r.user_id = u.id and r.role::text = 'admin')
on conflict (id) do update set role = 'admin';

create or replace function public.df_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;
create or replace function public.df_ha_permesso(p_sezione text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and (permessi is null or p_sezione = any(permessi)))
$$;
grant execute on function public.df_ha_permesso(text) to authenticated;
create policy profiles_se_stesso on public.profiles for select using (id = auth.uid() or public.df_is_admin());
create policy profiles_aggiorna_se_stesso on public.profiles for update using (id = auth.uid()) with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));

create table if not exists public.impostazioni_sito (
  chiave text primary key, valore text, aggiornato_il timestamptz not null default now()
);
alter table public.impostazioni_sito enable row level security;
create policy impostazioni_admin on public.impostazioni_sito for all using (public.df_is_admin()) with check (public.df_is_admin());

-- Blog (al posto di blog_posts: una riga per lingua, legate da gruppo_id)
create table if not exists public.articoli_blog (
  id uuid primary key default gen_random_uuid(),
  titolo text not null, slug text not null, estratto text, contenuto text,
  copertina_url text, copertina_credito text, copertina_credito_url text,
  autore_id uuid, autore_nome text, autore_avatar_url text,
  stato text not null default 'bozza', lingua text not null default 'it', gruppo_id uuid,
  pubblico text not null default 'clienti', categoria text, fonte text not null default 'manuale',
  programmato_il timestamptz, pubblicato_il timestamptz, letture int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (lingua, slug)
);
alter table public.articoli_blog drop constraint if exists articoli_blog_stato_check;
alter table public.articoli_blog add constraint articoli_blog_stato_check check (stato in ('bozza','da_approvare','programmato','pubblicato','scartato'));
alter table public.articoli_blog drop constraint if exists articoli_blog_lingua_check;
alter table public.articoli_blog add constraint articoli_blog_lingua_check check (lingua in ('it','en'));
create index if not exists articoli_blog_gruppo_idx on public.articoli_blog (gruppo_id);
create index if not exists articoli_blog_uscita_idx on public.articoli_blog (stato, programmato_il);
alter table public.articoli_blog enable row level security;
create policy articoli_pubblici on public.articoli_blog for select using (stato = 'pubblicato' or public.df_is_admin());
create policy articoli_admin on public.articoli_blog for all using (public.df_ha_permesso('marketing')) with check (public.df_ha_permesso('marketing'));

create or replace function public.articoli_blog_prepara() returns trigger language plpgsql as $$
begin
  new.slug := trim(both '-' from regexp_replace(translate(lower(coalesce(new.slug, '')), 'àáâäãèéêëìíîïòóôöõùúûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', '-', 'g'));
  if new.slug = '' then new.slug := left(new.id::text, 8) || '-' || new.lingua; end if;
  if new.gruppo_id is null then new.gruppo_id := new.id; end if;
  if new.stato = 'pubblicato' and new.pubblicato_il is null then new.pubblicato_il := coalesce(least(new.programmato_il, now()), now()); end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists articoli_blog_prepara on public.articoli_blog;
create trigger articoli_blog_prepara before insert or update on public.articoli_blog for each row execute function public.articoli_blog_prepara();

-- Articoli già usciti sul sito: italiano e inglese nello stesso gruppo
insert into public.articoli_blog (id, titolo, slug, estratto, contenuto, copertina_url, stato, lingua, gruppo_id, pubblicato_il, created_at, fonte)
select b.id, b.title_it, b.slug, b.excerpt_it, b.body_it, b.cover_image_url, case when b.status = 'published' then 'pubblicato' else 'bozza' end,
  'it', b.id, b.publish_at, b.created_at, 'sito'
from public.blog_posts b on conflict do nothing;
insert into public.articoli_blog (titolo, slug, estratto, contenuto, copertina_url, stato, lingua, gruppo_id, pubblicato_il, created_at, fonte)
select b.title_en, b.slug, b.excerpt_en, b.body_en, b.cover_image_url, case when b.status = 'published' then 'pubblicato' else 'bozza' end,
  'en', b.id, b.publish_at, b.created_at, 'sito'
from public.blog_posts b where coalesce(b.title_en, '') <> '' on conflict do nothing;

-- Registro attività e accessi, team
create table if not exists public.registro_azioni (
  id bigint generated always as identity primary key, autore_id uuid references public.profiles(id) on delete set null,
  azione text not null, dettagli jsonb not null default '{}'::jsonb, created_at timestamptz not null default now());
alter table public.registro_azioni enable row level security;
create policy registro_azioni_team on public.registro_azioni for select using (public.df_ha_permesso('team'));
create table if not exists public.registro_accessi (
  id bigint generated always as identity primary key, profile_id uuid references public.profiles(id) on delete set null,
  email text, evento text not null, ip text, dispositivo text, created_at timestamptz not null default now());
alter table public.registro_accessi enable row level security;
create policy registro_accessi_team on public.registro_accessi for select using (public.df_ha_permesso('team'));
create or replace function public.df_registra(p_azione text, p_dettagli jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role in ('admin','manager')) then return; end if;
  insert into public.registro_azioni (autore_id, azione, dettagli) values (auth.uid(), p_azione, coalesce(p_dettagli, '{}'::jsonb));
exception when others then null;
end $$;
revoke all on function public.df_registra(text, jsonb) from public, anon, authenticated;
create or replace function public.registra_accesso(p_evento text, p_email text, p_dispositivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_ip text;
begin
  if p_evento not in ('login','login_fallito','logout','rientro') then return; end if;
  if p_evento <> 'login_fallito' and auth.uid() is null then return; end if;
  begin v_ip := split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1); exception when others then v_ip := null; end;
  insert into public.registro_accessi (profile_id, email, evento, ip, dispositivo)
  values (case when p_evento = 'login_fallito' then null else auth.uid() end,
    left(lower(coalesce(p_email, (select email from public.profiles where id = auth.uid()))), 200), p_evento, left(v_ip, 60), left(p_dispositivo, 300));
exception when others then null;
end $$;
grant execute on function public.registra_accesso(text, text, text) to anon, authenticated;
create or replace function public.team_elenco() returns table (id uuid, nome text, cognome text, email text, role text, permessi text[], ultimo_accesso timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.df_ha_permesso('team') then raise exception 'Non hai il permesso Team'; end if;
  return query select p.id, p.nome, p.cognome, p.email, p.role, p.permessi,
    (select max(a.created_at) from public.registro_accessi a where a.profile_id = p.id and a.evento = 'login')
    from public.profiles p where p.role in ('admin','manager') order by p.permessi is not null, p.nome;
end $$;
revoke all on function public.team_elenco() from public, anon;
grant execute on function public.team_elenco() to authenticated;

-- Contatori del menu (si riempiono nelle fasi successive)
create or replace function public.admin_contatori() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.df_is_admin() then return '{}'::jsonb; end if;
  return jsonb_build_object('contenuti', (select count(*) from public.articoli_blog where stato = 'da_approvare'));
end $$;
grant execute on function public.admin_contatori() to authenticated;
