-- Reparto Iscritti e impostazioni del marketing (kit Pilota, fase 1 adattata).
-- Rieseguibile: crea solo ciò che manca.

-- Chi è amministratore del sito (stesso account dell'area privata).
create or replace function nocanty_private.is_admin()
 returns boolean language sql stable security definer set search_path to '' as $$
 select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role = 'admin')
$$;
revoke all on function nocanty_private.is_admin() from public, anon;
grant execute on function nocanty_private.is_admin() to authenticated;

-- Impostazioni del reparto marketing: una riga per chiave.
create table if not exists nocanty_private.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table nocanty_private.settings enable row level security;
insert into nocanty_private.settings(key, value) values
 ('marketing', '{"decide":"ia","limits":{"articles":1,"newsletters":1,"posts_per_social":3},"audiences":["Imprenditori","Academy"]}'::jsonb)
on conflict (key) do nothing;

-- Ogni persona una volta sola, con le liste a cui è iscritta.
create table if not exists nocanty_private.email_contacts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(btrim(email)) and email like '%@%'),
  name text not null default '',
  locale text not null default 'it',
  source text not null default '',
  unsubscribe_token uuid not null default gen_random_uuid(),
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table nocanty_private.email_contacts enable row level security;

-- L'iscrizione a una lista è il consenso per quella lista (la newsletter si riceve solo se si è nella lista «newsletter»).
create table if not exists nocanty_private.email_list_members (
  contact_id uuid not null references nocanty_private.email_contacts(id) on delete cascade,
  list text not null,
  created_at timestamptz not null default now(),
  primary key (contact_id, list)
);
alter table nocanty_private.email_list_members enable row level security;

create or replace function nocanty_private.add_to_list(p_email text, p_name text, p_locale text, p_source text, p_list text)
 returns uuid language plpgsql security definer set search_path to '' as $$
declare v_id uuid; v_email text := lower(btrim(p_email));
begin
  if v_email is null or v_email not like '%@%' then return null; end if;
  insert into nocanty_private.email_contacts(email, name, locale, source)
  values (v_email, coalesce(btrim(p_name), ''), coalesce(p_locale, 'it'), coalesce(p_source, ''))
  on conflict (email) do update set
    name = case when nocanty_private.email_contacts.name = '' then excluded.name else nocanty_private.email_contacts.name end,
    unsubscribed_at = null
  returning id into v_id;
  insert into nocanty_private.email_list_members(contact_id, list) values (v_id, p_list) on conflict do nothing;
  return v_id;
end $$;
revoke all on function nocanty_private.add_to_list(text,text,text,text,text) from public, anon, authenticated;

-- I moduli del sito che già esistono riempiono le liste da soli.
create or replace function nocanty_private.on_book_subscriber()
 returns trigger language plpgsql security definer set search_path to '' as $$
begin
  perform nocanty_private.add_to_list(new.email, '', new.locale, 'Pagina Libri', 'Uscita libro: ' || new.book);
  return new;
end $$;
drop trigger if exists nocanty_private_book_subscriber on public.book_subscribers;
create trigger nocanty_private_book_subscriber after insert on public.book_subscribers
 for each row execute function nocanty_private.on_book_subscriber();

create or replace function nocanty_private.on_contact_message()
 returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if new.message like 'lab-event-invite:%' then
    perform nocanty_private.add_to_list(new.email, new.name, new.locale, 'Invito Cria', 'Invito Cria');
  end if;
  return new;
end $$;
drop trigger if exists nocanty_private_contact_message on public.contact_messages;
create trigger nocanty_private_contact_message after insert on public.contact_messages
 for each row execute function nocanty_private.on_contact_message();

-- Recupera chi si era già iscritto.
select nocanty_private.add_to_list(email, '', locale, 'Pagina Libri', 'Uscita libro: ' || book) from public.book_subscribers;
select nocanty_private.add_to_list(email, name, locale, 'Invito Cria', 'Invito Cria') from public.contact_messages where message like 'lab-event-invite:%';

-- Letture e scritture per l'area privata, solo per l'amministratore.
create or replace function public.nocanty_private_contacts()
 returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'email', c.email, 'name', c.name, 'source', c.source, 'locale', c.locale,
      'created_at', c.created_at, 'unsubscribed', c.unsubscribed_at is not null,
      'lists', coalesce((select jsonb_agg(m.list order by m.list) from nocanty_private.email_list_members m where m.contact_id = c.id), '[]'::jsonb))
    order by c.created_at desc) from nocanty_private.email_contacts c), '[]'::jsonb);
end $$;

create or replace function public.nocanty_private_marketing_settings()
 returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  return (select value from nocanty_private.settings where key = 'marketing');
end $$;

create or replace function public.nocanty_private_save_marketing_settings(p_decide text, p_articles int, p_newsletters int, p_posts int)
 returns jsonb language plpgsql security definer set search_path to '' as $$
declare v jsonb;
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  if p_decide not in ('ia','io') or p_articles not between 0 and 14 or p_newsletters not between 0 and 7 or p_posts not between 0 and 21 then
    raise exception 'Valori non validi' using errcode = '22023';
  end if;
  update nocanty_private.settings set value = value || jsonb_build_object('decide', p_decide,
    'limits', jsonb_build_object('articles', p_articles, 'newsletters', p_newsletters, 'posts_per_social', p_posts)), updated_at = now()
  where key = 'marketing' returning value into v;
  return v;
end $$;

revoke all on function public.nocanty_private_contacts() from public, anon;
revoke all on function public.nocanty_private_marketing_settings() from public, anon;
revoke all on function public.nocanty_private_save_marketing_settings(text,int,int,int) from public, anon;
grant execute on function public.nocanty_private_contacts() to authenticated;
grant execute on function public.nocanty_private_marketing_settings() to authenticated;
grant execute on function public.nocanty_private_save_marketing_settings(text,int,int,int) to authenticated;
