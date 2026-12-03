-- Nocanty — contatore delle letture degli articoli (21 novembre 2026)
-- Somma le visite delle 4 lingue dello stesso articolo. Restituisce solo gli articoli
-- con almeno 50 letture: sotto quella soglia il numero non si mostra.

create or replace function public.letture_articoli()
returns table (gruppo_id uuid, letture bigint)
language sql stable security definer set search_path = public as $$
  select a.gruppo_id, sum(v.visite)::bigint as letture
  from public.articoli_blog a
  join public.visite_pagine v on v.pagina = '/blog/' || a.slug
  where a.stato = 'pubblicato'
  group by a.gruppo_id
  having sum(v.visite) >= 50
$$;
grant execute on function public.letture_articoli() to anon, authenticated;

-- Linee editoriali: il primo post del giorno di uscita annuncia l'articolo
update public.impostazioni_sito
set valore = valore || E'\n\nANNUNCIO\nIl giorno dell''uscita, il primo post su ogni social inizia con «Nuovo articolo sul blog:» seguito dal titolo (tradotto nella lingua del post: «New on the blog:», «Nouvel article sur le blog :», «Новая статья в блоге:»).',
    aggiornato_il = now()
where chiave = 'linee_editoriali' and valore not like '%Nuovo articolo sul blog:%';

-- Nocanty — piano della settimana: giorni e orari di uscita per blog e social (21 novembre 2026)
-- Giorni: 1 = lunedì … 7 = domenica. Orari in ora italiana. Lo legge il compito del lunedì tramite la funzione marketing-bozze.
insert into public.impostazioni_sito (chiave, valore) values
  ('piano_settimana', '{"blog": {"2": ["18:00"], "5": ["18:00"]}, "facebook": {"1": ["19:00"], "2": ["19:00"], "3": ["19:00"], "4": ["19:00"], "5": ["19:00"], "6": ["19:00"], "7": ["19:00"]}, "instagram": {"1": ["19:00"], "2": ["19:00"], "3": ["19:00"], "4": ["19:00"], "5": ["19:00"], "6": ["19:00"], "7": ["19:00"]}, "tiktok": {"1": ["19:00"], "2": ["19:00"], "3": ["19:00"], "4": ["19:00"], "5": ["19:00"], "6": ["19:00"], "7": ["19:00"]}, "linkedin": {"1": ["19:00"], "2": ["19:00"], "3": ["19:00"], "4": ["19:00"], "5": ["19:00"], "6": ["19:00"], "7": ["19:00"]}}')
on conflict (chiave) do nothing;

-- Nocanty — da dove arrivano le iscritte (21 novembre 2026)
-- All'iscrizione il sito manda, insieme ai dati, la provenienza del primo contatto (fonte, pagina, campagna).
-- Un trigger la copia in iscrizioni_origine; la leggono solo gli admin (Marketing → Statistiche).
create table if not exists public.iscrizioni_origine (
  profile_id uuid primary key references auth.users(id) on delete cascade,
  tipo       text not null default 'cliente',
  fonte      text not null default 'diretto',
  pagina     text,
  campagna   text,
  created_at timestamptz not null default now()
);
alter table public.iscrizioni_origine enable row level security;
create policy iscrizioni_origine_admin on public.iscrizioni_origine for select using (public.df_is_admin());

create or replace function public.df_salva_origine_iscrizione() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb := new.raw_user_meta_data -> 'origine';
begin
  begin
    insert into public.iscrizioni_origine (profile_id, tipo, fonte, pagina, campagna)
    values (new.id,
            case when new.raw_user_meta_data ? 'registrazione_professionista' then 'professionista' else 'cliente' end,
            lower(left(coalesce(o ->> 'fonte', 'diretto'), 30)),
            left(o ->> 'pagina', 200),
            left(o ->> 'campagna', 100))
    on conflict (profile_id) do nothing;
  exception when others then null;  -- l'iscrizione non deve mai fallire per questo
  end;
  return new;
end $$;

drop trigger if exists df_origine_iscrizione on auth.users;
create trigger df_origine_iscrizione after insert on auth.users
  for each row execute function public.df_salva_origine_iscrizione();

-- Il contatore visite riconosce anche YouTube
create or replace function public.registra_visita(p_pagina text, p_fonte text) returns void
language plpgsql security definer set search_path = public as $$
declare v_pagina text := left(split_part(coalesce(p_pagina, '/'), '?', 1), 200);
        v_fonte text := lower(left(coalesce(p_fonte, 'diretto'), 30));
begin
  if v_pagina !~ '^/' or v_pagina ~ '^/(dashboard|admin|login|password|reset)' then return; end if;
  if v_fonte not in ('google', 'instagram', 'facebook', 'tiktok', 'linkedin', 'youtube', 'whatsapp', 'diretto') then v_fonte := 'altro'; end if;
  insert into public.visite_pagine (giorno, pagina, fonte, visite)
  values ((now() at time zone 'Europe/Zurich')::date, v_pagina, v_fonte, 1)
  on conflict (giorno, pagina, fonte) do update set visite = visite_pagine.visite + 1;
end $$;

-- Nocanty — notifiche (21 novembre 2026)
-- Campanella nelle dashboard di clienti, professionisti e admin. Le crea il database da solo:
-- appuntamenti, richieste di contatto, acquisti, candidature, abbonamenti, assistenza, bozze del blog.
-- Il testo si compone nella lingua di chi legge (tipo + dati). Più avanti partiranno anche le email.
-- Nota: esiste una vecchia tabella "notifiche" (vuota, non usata dal sito): la lasciamo com'è e usiamo "notifiche_utente".

create table if not exists public.notifiche_utente (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  tipo          text not null,
  dati          jsonb not null default '{}'::jsonb,
  link          text,
  letta         boolean not null default false,
  email_inviata boolean not null default false,
  created_at    timestamptz not null default now()
);
create index if not exists notifiche_utente_profilo_idx on public.notifiche_utente (profile_id, created_at desc);
alter table public.notifiche_utente enable row level security;
create policy notifiche_utente_proprie_select on public.notifiche_utente for select using (profile_id = auth.uid());
create policy notifiche_utente_proprie_update on public.notifiche_utente for update using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy notifiche_utente_proprie_delete on public.notifiche_utente for delete using (profile_id = auth.uid());

-- ── Funzioni di appoggio ─────────────────────────────────────
create or replace function public.df_notifica(p_profilo uuid, p_tipo text, p_dati jsonb, p_link text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_profilo is null or p_profilo = auth.uid() then return; end if;   -- chi fa l'azione non riceve la notifica
  insert into public.notifiche_utente (profile_id, tipo, dati, link) values (p_profilo, p_tipo, coalesce(p_dati, '{}'::jsonb), p_link);
end $$;

create or replace function public.df_notifica_admin(p_tipo text, p_dati jsonb, p_link text) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from public.profiles where role = 'admin' loop
    perform public.df_notifica(r.id, p_tipo, p_dati, p_link);
  end loop;
end $$;

create or replace function public.df_nome(p_profilo uuid) returns text
language sql stable security definer set search_path = public as $$
  select trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')) from public.profiles where id = p_profilo
$$;

create or replace function public.df_nome_prof(p_prof uuid) returns text
language sql stable security definer set search_path = public as $$
  select trim(coalesce(pr.titolo || ' ', '') || coalesce(p.nome, '') || ' ' || coalesce(p.cognome, ''))
    from public.professionisti pr join public.profiles p on p.id = pr.profile_id where pr.id = p_prof
$$;

revoke all on function public.df_notifica(uuid, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.df_notifica_admin(text, jsonb, text) from public, anon, authenticated;

-- ── Appuntamenti ─────────────────────────────────────────────
create or replace function public.df_notifiche_appuntamenti() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_tipo text; v_prof_profilo uuid; v_nome_prof text; v_quando text;
begin
  begin
    if tg_op = 'INSERT' then v_tipo := 'appuntamento_nuovo';
    elsif new.stato is distinct from old.stato and new.stato in ('confermato', 'annullato') then v_tipo := 'appuntamento_' || new.stato;
    elsif new.data_ora_inizio is distinct from old.data_ora_inizio then v_tipo := 'appuntamento_spostato';
    else return new; end if;
    v_quando := to_char(new.data_ora_inizio at time zone 'Europe/Zurich', 'YYYY-MM-DD"T"HH24:MI');
    if new.professionista_id is not null then
      select profile_id into v_prof_profilo from public.professionisti where id = new.professionista_id;
      v_nome_prof := public.df_nome_prof(new.professionista_id);
      perform public.df_notifica(v_prof_profilo, v_tipo, jsonb_build_object('con', public.df_nome(new.cliente_id), 'quando', v_quando), '/dashboard/professionista/calendario');
    else
      v_nome_prof := 'Olga Gorobets';
      perform public.df_notifica_admin(v_tipo, jsonb_build_object('con', public.df_nome(new.cliente_id), 'quando', v_quando), '/dashboard/admin/calendario');
    end if;
    perform public.df_notifica(new.cliente_id, v_tipo, jsonb_build_object('con', v_nome_prof, 'quando', v_quando), '/dashboard/cliente');
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_notifiche_appuntamenti on public.appuntamenti;
create trigger df_notifiche_appuntamenti after insert or update of stato, data_ora_inizio on public.appuntamenti
  for each row execute function public.df_notifiche_appuntamenti();

-- ── Richieste di contatto ────────────────────────────────────
create or replace function public.df_notifiche_richieste() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_prof_profilo uuid;
begin
  begin
    if tg_op = 'INSERT' then
      select profile_id into v_prof_profilo from public.professionisti where id = new.professionista_id;
      perform public.df_notifica(v_prof_profilo, 'richiesta_nuova', jsonb_build_object('con', public.df_nome(new.cliente_id)), '/dashboard/professionista/richieste');
    elsif new.stato is distinct from old.stato and new.stato in ('accettata', 'rifiutata') then
      perform public.df_notifica(new.cliente_id, 'richiesta_' || new.stato, jsonb_build_object('con', public.df_nome_prof(new.professionista_id)), '/dashboard/cliente/richieste');
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_notifiche_richieste on public.richieste_contatto;
create trigger df_notifiche_richieste after insert or update of stato on public.richieste_contatto
  for each row execute function public.df_notifiche_richieste();

-- ── Acquisti ─────────────────────────────────────────────────
create or replace function public.df_notifiche_acquisti() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_prodotto text;
begin
  begin
    select nome into v_prodotto from public.prodotti where id = new.prodotto_id;
    perform public.df_notifica(new.cliente_id, 'acquisto_confermato', jsonb_build_object('prodotto', v_prodotto), '/dashboard/cliente/consulenza');
    perform public.df_notifica_admin('acquisto_nuovo', jsonb_build_object('con', public.df_nome(new.cliente_id), 'prodotto', v_prodotto), '/dashboard/admin/vendite');
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_notifiche_acquisti on public.acquisti;
create trigger df_notifiche_acquisti after insert on public.acquisti
  for each row execute function public.df_notifiche_acquisti();

-- ── Candidature dei professionisti ───────────────────────────
create or replace function public.df_notifiche_candidature() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if tg_op = 'INSERT' then
      perform public.df_notifica_admin('candidatura_nuova', jsonb_build_object('con', public.df_nome(new.profile_id)), '/dashboard/admin/professionisti');
    elsif new.stato_verifica is distinct from old.stato_verifica and new.stato_verifica in ('verificato', 'rifiutato') then
      perform public.df_notifica(new.profile_id, 'candidatura_' || new.stato_verifica, '{}'::jsonb, '/dashboard/professionista/abbonamento');
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_notifiche_candidature on public.professionisti;
create trigger df_notifiche_candidature after insert or update of stato_verifica on public.professionisti
  for each row execute function public.df_notifiche_candidature();

-- ── Abbonamenti pagati ───────────────────────────────────────
create or replace function public.df_notifiche_abbonamenti() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_prof_profilo uuid;
begin
  begin
    select profile_id into v_prof_profilo from public.professionisti where id = new.professionista_id;
    perform public.df_notifica(v_prof_profilo, 'abbonamento_attivato', jsonb_build_object('fino', to_char(new.periodo_al at time zone 'Europe/Zurich', 'YYYY-MM-DD')), '/dashboard/professionista/abbonamento');
    perform public.df_notifica_admin('abbonamento_pagato', jsonb_build_object('con', public.df_nome_prof(new.professionista_id), 'importo', new.importo), '/dashboard/admin/professionisti');
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_notifiche_abbonamenti on public.abbonamenti_pagamenti;
create trigger df_notifiche_abbonamenti after insert on public.abbonamenti_pagamenti
  for each row execute function public.df_notifiche_abbonamenti();

-- ── Assistenza ───────────────────────────────────────────────
create or replace function public.df_notifiche_ticket() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.destinatario = 'cliente' then
      perform public.df_notifica(new.cliente_id, 'ticket_nuovo', jsonb_build_object('titolo', new.titolo), '/dashboard/cliente/assistenza');
    else
      perform public.df_notifica_admin('ticket_nuovo', jsonb_build_object('titolo', new.titolo, 'con', public.df_nome(new.cliente_id)), '/dashboard/admin/assistenza/' || new.id);
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_notifiche_ticket on public.tickets;
create trigger df_notifiche_ticket after insert on public.tickets
  for each row execute function public.df_notifiche_ticket();

create or replace function public.df_notifiche_messaggi() returns trigger
language plpgsql security definer set search_path = public as $$
declare t record;
begin
  begin
    select id, cliente_id, titolo into t from public.tickets where id = new.ticket_id;
    if new.mittente_id = t.cliente_id then
      perform public.df_notifica_admin('ticket_risposta', jsonb_build_object('titolo', t.titolo, 'con', public.df_nome(t.cliente_id)), '/dashboard/admin/assistenza/' || t.id);
    else
      perform public.df_notifica(t.cliente_id, 'ticket_risposta', jsonb_build_object('titolo', t.titolo, 'con', 'Nocanty'), '/dashboard/cliente/assistenza');
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_notifiche_messaggi on public.messaggi_ticket;
create trigger df_notifiche_messaggi after insert on public.messaggi_ticket
  for each row execute function public.df_notifiche_messaggi();

-- ── Bozze del blog da approvare (una per articolo, versione italiana) ──
create or replace function public.df_notifiche_bozze() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.stato = 'da_approvare' and coalesce(new.lingua, 'it') = 'it' then
      perform public.df_notifica_admin('bozza_da_approvare', jsonb_build_object('titolo', new.titolo, 'quando', to_char(new.programmato_il at time zone 'Europe/Zurich', 'YYYY-MM-DD"T"HH24:MI')), '/dashboard/admin/blog/' || new.id);
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_notifiche_bozze on public.articoli_blog;
create trigger df_notifiche_bozze after insert on public.articoli_blog
  for each row execute function public.df_notifiche_bozze();

-- Nocanty — copertine degli articoli con foto Unsplash (21 novembre 2026)
-- Unsplash chiede di citare il fotografo: nome e link al profilo.
alter table public.articoli_blog add column if not exists copertina_credito text;
alter table public.articoli_blog add column if not exists copertina_credito_url text;

-- Nocanty — email: newsletter con consenso, email delle notifiche, campagne (21 novembre 2026)
-- Invio tramite Resend dalla funzione "invia-email", chiamata dal giro automatico ogni 10 minuti.

-- ── Preferenze email sul profilo ─────────────────────────────
alter table public.profiles add column if not exists newsletter boolean not null default false;
alter table public.profiles add column if not exists newsletter_consenso_il timestamptz;
alter table public.profiles add column if not exists newsletter_token text unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''));
alter table public.profiles add column if not exists notifiche_email boolean not null default true;
alter table public.profiles add column if not exists lingua text not null default 'it';
update public.profiles set newsletter_token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') where newsletter_token is null;

-- All'iscrizione: consenso newsletter e lingua arrivano con i dati dell'account
create or replace function public.df_profilo_preferenze() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb;
begin
  begin
    select raw_user_meta_data into m from auth.users where id = new.id;
    update public.profiles set
      newsletter = coalesce((m ->> 'newsletter')::boolean, false),
      newsletter_consenso_il = case when (m ->> 'newsletter')::boolean then now() end,
      lingua = case when m ->> 'lingua' in ('it', 'en') then m ->> 'lingua' else 'it' end
    where id = new.id;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_profilo_preferenze on public.profiles;
create trigger df_profilo_preferenze after insert on public.profiles for each row execute function public.df_profilo_preferenze();

-- Le mie preferenze (dal profilo e dall'invito nella dashboard)
create or replace function public.mie_preferenze_email(p_newsletter boolean, p_notifiche boolean, p_lingua text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Accesso richiesto'; end if;
  update public.profiles set
    newsletter = coalesce(p_newsletter, newsletter),
    newsletter_consenso_il = case when p_newsletter is true and not newsletter then now() when p_newsletter is false then null else newsletter_consenso_il end,
    notifiche_email = coalesce(p_notifiche, notifiche_email),
    lingua = case when p_lingua in ('it', 'en') then p_lingua else lingua end
  where id = auth.uid();
end $$;
revoke all on function public.mie_preferenze_email(boolean, boolean, text) from public, anon;
grant execute on function public.mie_preferenze_email(boolean, boolean, text) to authenticated;

-- Disiscrizione con un clic dal link nell'email (senza accesso)
create or replace function public.newsletter_disiscrivi(p_token text) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.profiles set newsletter = false, newsletter_consenso_il = null where newsletter_token = p_token and length(p_token) = 64;
  get diagnostics n = row_count;
  return n > 0;
end $$;
grant execute on function public.newsletter_disiscrivi(text) to anon, authenticated;

-- ── Campagne email ───────────────────────────────────────────
create table if not exists public.campagne_email (
  id             uuid primary key default gen_random_uuid(),
  titolo         text not null,
  oggetto        jsonb not null default '{}'::jsonb,   -- { it, en, fr, ru }
  anteprima      jsonb not null default '{}'::jsonb,   -- testo che si vede accanto all'oggetto
  contenuto      jsonb not null default '{}'::jsonb,   -- HTML per lingua
  destinatari    text not null default 'clienti' check (destinatari in ('clienti', 'professionisti', 'tutti')),
  stato          text not null default 'bozza' check (stato in ('bozza', 'da_approvare', 'programmata', 'in_invio', 'inviata', 'scartata')),
  programmata_il timestamptz,
  inviata_il     timestamptz,
  fonte          text not null default 'manuale',
  n_destinatari  int not null default 0,
  n_inviate      int not null default 0,
  n_aperte       int not null default 0,
  n_click        int not null default 0,
  errore         text,
  creata_da      uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  aggiornata_il  timestamptz not null default now()
);
alter table public.campagne_email enable row level security;
create policy campagne_marketing on public.campagne_email for all using (public.df_ha_permesso('marketing')) with check (public.df_ha_permesso('marketing'));

create table if not exists public.invii_email (
  id          bigint generated always as identity primary key,
  campagna_id uuid references public.campagne_email(id) on delete cascade,
  profile_id  uuid references public.profiles(id) on delete set null,
  email       text,
  tipo        text not null default 'newsletter',   -- newsletter | notifica | prova
  resend_id   text,
  stato       text not null default 'inviata',      -- inviata | aperta | cliccata | rimbalzata | errore
  created_at  timestamptz not null default now()
);
create index if not exists invii_email_resend_idx on public.invii_email (resend_id);
alter table public.invii_email enable row level security;
create policy invii_marketing on public.invii_email for select using (public.df_ha_permesso('marketing'));

-- Iscritti alla newsletter per gruppo (per il pannello)
create or replace function public.newsletter_iscritti() returns table (clienti bigint, professionisti bigint, totale_clienti bigint, totale_professionisti bigint)
language sql stable security definer set search_path = public as $$
  select count(*) filter (where newsletter and role in ('cliente', 'utente')),
         count(*) filter (where newsletter and role = 'professionista'),
         count(*) filter (where role in ('cliente', 'utente')),
         count(*) filter (where role = 'professionista')
    from public.profiles where public.df_ha_permesso('marketing')
$$;
grant execute on function public.newsletter_iscritti() to authenticated;

-- Notifica all'admin quando arriva una newsletter da approvare
create or replace function public.df_notifiche_campagne() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.stato = 'da_approvare' then
      perform public.df_notifica_admin('newsletter_da_approvare', jsonb_build_object('titolo', new.titolo, 'quando', to_char(new.programmata_il at time zone 'Europe/Zurich', 'YYYY-MM-DD"T"HH24:MI')), '/dashboard/admin/marketing/email/' || new.id);
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_notifiche_campagne on public.campagne_email;
create trigger df_notifiche_campagne after insert on public.campagne_email for each row execute function public.df_notifiche_campagne();

-- ── Mittenti e risposte (modificabili in Impostazioni marketing) ──
insert into public.impostazioni_sito (chiave, valore) values
  ('email_mittente_notifiche', 'Nocanty <notifiche@www.nocanty.com>'),
  ('email_mittente_newsletter', 'Nocanty <newsletter@www.nocanty.com>'),
  ('email_risposte', 'divorziosemplice@gmail.com'),
  ('funzione_email_url', 'https://oatqjgvwndmfksxdfcby.supabase.co/functions/v1/invia-email')
on conflict (chiave) do nothing;

-- ── Il giro automatico chiama anche la funzione delle email ──
create or replace function public.marketing_giro() returns void
language plpgsql security definer set search_path = public as $$
declare v_hook text; v_rich text; v_url text; v_key text; v_email text;
begin
  update public.articoli_blog set stato = 'pubblicato', pubblicato_il = coalesce(programmato_il, now())
    where stato = 'programmato' and programmato_il <= now();

  select valore into v_rich from public.impostazioni_sito where chiave = 'rigenera_richiesta';
  select valore into v_hook from public.impostazioni_sito where chiave = 'deploy_hook_url';
  if v_rich is not null and v_hook is not null and v_rich::timestamptz < now() - interval '2 minutes' then
    perform net.http_post(url := v_hook, body := '{}'::jsonb);
    delete from public.impostazioni_sito where chiave = 'rigenera_richiesta';
  end if;

  select valore into v_url from public.impostazioni_sito where chiave = 'funzione_social_url';
  select valore into v_key from public.impostazioni_sito where chiave = 'chiave_cron';
  if v_url is not null and v_key is not null
     and (exists (select 1 from public.post_social where stato = 'programmato' and programmato_il <= now())
          or (extract(hour from now() at time zone 'utc') = 5 and extract(minute from now()) < 10)) then
    perform net.http_post(url := v_url, body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave-cron', v_key));
  end if;

  -- email: newsletter programmate in scadenza o notifiche ancora da spedire
  select valore into v_email from public.impostazioni_sito where chiave = 'funzione_email_url';
  if v_email is not null and v_key is not null
     and (exists (select 1 from public.campagne_email where stato = 'programmata' and programmata_il <= now())
          or exists (select 1 from public.notifiche_utente where not email_inviata and created_at > now() - interval '1 day')) then
    perform net.http_post(url := v_email, body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave-cron', v_key));
  end if;
end $$;

-- Contatori della campagna (aperture e clic, dal webhook di Resend)
create or replace function public.df_conta_campagna(p_id uuid, p_campo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_campo = 'aperte' then update public.campagne_email set n_aperte = n_aperte + 1 where id = p_id;
  elsif p_campo = 'click' then update public.campagne_email set n_click = n_click + 1 where id = p_id; end if;
end $$;
revoke all on function public.df_conta_campagna(uuid, text) from public, anon, authenticated;

-- Piano della settimana: la newsletter (valore iniziale giovedì alle 10:00, si cambia dal pannello)
update public.impostazioni_sito
   set valore = (valore::jsonb || '{"newsletter": {"4": ["10:00"]}}'::jsonb)::text
 where chiave = 'piano_settimana' and not (valore::jsonb ? 'newsletter');

-- Email automatiche: per ogni evento un interruttore e il testo (suggerito o modificato) in 4 lingue
create table if not exists public.email_automatiche (
  evento text primary key,
  attiva boolean not null default true,
  gruppo text not null,              -- clienti | professionisti | tutti | staff
  ordine int not null default 0,
  titolo text not null,
  quando text not null,              -- spiegazione di quando parte
  variabili text[] not null default '{}',
  testi jsonb,                       -- testi modificati { it: { oggetto, testo, pulsante }, ... } (vuoto = suggeriti)
  testi_suggeriti jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.email_automatiche enable row level security;
create policy email_auto_leggi on public.email_automatiche for select to authenticated using (public.df_ha_permesso('marketing'));
create policy email_auto_modifica on public.email_automatiche for update to authenticated using (public.df_ha_permesso('marketing')) with check (public.df_ha_permesso('marketing'));

-- Le email che già partivano restano accese; le 4 nuove partono spente: le accendi tu
insert into public.email_automatiche (evento, attiva, gruppo, ordine, titolo, quando, variabili, testi_suggeriti) values
  ('benvenuto', false, 'clienti', 1, 'Benvenuta', 'Quando una donna si iscrive al sito', array['nome']::text[], '{"it": {"oggetto": "Benvenuta in Nocanty, {nome}", "testo": "Ciao {nome},\n\nla tua area personale è pronta. Lì trovi i professionisti verificati, i tuoi documenti, gli appuntamenti e le richieste, tutto in un unico posto.\n\nSe vuoi, Olga può accompagnarti passo passo: scopri il suo percorso dalla tua area.", "pulsante": "Vai alla mia area"}, "en": {"oggetto": "Welcome to Nocanty, {nome}", "testo": "Hi {nome},\n\nyour personal area is ready. There you''ll find verified professionals, your documents, appointments and requests, all in one place.\n\nIf you wish, Olga can guide you step by step: discover her path from your area.", "pulsante": "Go to my area"}, "fr": {"oggetto": "Bienvenue sur Nocanty, {nome}", "testo": "Bonjour {nome},\n\nvotre espace personnel est prêt. Vous y trouverez les professionnels vérifiés, vos documents, vos rendez-vous et vos demandes, au même endroit.\n\nSi vous le souhaitez, Olga peut vous accompagner pas à pas : découvrez son parcours depuis votre espace.", "pulsante": "Aller à mon espace"}, "ru": {"oggetto": "Добро пожаловать в Nocanty, {nome}", "testo": "Здравствуйте, {nome}!\n\nВаш личный кабинет готов. Там вы найдёте проверенных специалистов, свои документы, встречи и запросы — всё в одном месте.\n\nЕсли хотите, Ольга может сопровождать вас шаг за шагом: узнайте о её программе в кабинете.", "pulsante": "Перейти в кабинет"}}'::jsonb),
  ('acquisto_confermato', true, 'clienti', 2, 'Acquisto confermato', 'Quando una cliente paga una consulenza o un ebook', array['nome', 'prodotto']::text[], '{"it": {"oggetto": "Acquisto confermato: {prodotto}", "testo": "Ciao {nome},\n\ngrazie: il tuo acquisto «{prodotto}» è confermato. Lo trovi nella tua area personale.\n\nSegue fattura elettronica entro 15 giorni.", "pulsante": "Apri la mia area"}, "en": {"oggetto": "Purchase confirmed: {prodotto}", "testo": "Hi {nome},\n\nthank you: your purchase «{prodotto}» is confirmed. You''ll find it in your personal area.\n\nThe electronic invoice will follow within 15 days.", "pulsante": "Open my area"}, "fr": {"oggetto": "Achat confirmé : {prodotto}", "testo": "Bonjour {nome},\n\nmerci : votre achat « {prodotto} » est confirmé. Vous le trouverez dans votre espace personnel.\n\nLa facture électronique suivra sous 15 jours.", "pulsante": "Ouvrir mon espace"}, "ru": {"oggetto": "Покупка подтверждена: {prodotto}", "testo": "Здравствуйте, {nome}!\n\nСпасибо: ваша покупка «{prodotto}» подтверждена. Она доступна в личном кабинете.\n\nЭлектронный счёт будет выставлен в течение 15 дней.", "pulsante": "Открыть кабинет"}}'::jsonb),
  ('appuntamento_nuovo', true, 'tutti', 3, 'Nuovo appuntamento', 'Quando viene fissato un appuntamento (lo ricevono la cliente e il professionista)', array['nome', 'con', 'quando']::text[], '{"it": {"oggetto": "Appuntamento fissato con {con} · {quando}", "testo": "Ciao {nome},\n\nhai un nuovo appuntamento con {con}: {quando}.\n\nSe hai collegato il calendario, lo trovi già anche sul telefono.", "pulsante": "Vedi l''appuntamento"}, "en": {"oggetto": "Appointment booked with {con} · {quando}", "testo": "Hi {nome},\n\nyou have a new appointment with {con}: {quando}.\n\nIf you''ve linked your calendar, it''s already on your phone too.", "pulsante": "See the appointment"}, "fr": {"oggetto": "Rendez-vous fixé avec {con} · {quando}", "testo": "Bonjour {nome},\n\nvous avez un nouveau rendez-vous avec {con} : {quando}.\n\nSi vous avez lié votre agenda, il est déjà aussi sur votre téléphone.", "pulsante": "Voir le rendez-vous"}, "ru": {"oggetto": "Назначена встреча с {con} · {quando}", "testo": "Здравствуйте, {nome}!\n\nУ вас новая встреча с {con}: {quando}.\n\nЕсли календарь подключён, встреча уже есть и в телефоне.", "pulsante": "Посмотреть встречу"}}'::jsonb),
  ('appuntamento_confermato', true, 'tutti', 4, 'Appuntamento confermato', 'Quando un appuntamento viene confermato', array['nome', 'con', 'quando']::text[], '{"it": {"oggetto": "Appuntamento confermato con {con} · {quando}", "testo": "Ciao {nome},\n\nl''appuntamento con {con} è confermato: {quando}.", "pulsante": "Vedi l''appuntamento"}, "en": {"oggetto": "Appointment confirmed with {con} · {quando}", "testo": "Hi {nome},\n\nyour appointment with {con} is confirmed: {quando}.", "pulsante": "See the appointment"}, "fr": {"oggetto": "Rendez-vous confirmé avec {con} · {quando}", "testo": "Bonjour {nome},\n\nle rendez-vous avec {con} est confirmé : {quando}.", "pulsante": "Voir le rendez-vous"}, "ru": {"oggetto": "Встреча с {con} подтверждена · {quando}", "testo": "Здравствуйте, {nome}!\n\nВстреча с {con} подтверждена: {quando}.", "pulsante": "Посмотреть встречу"}}'::jsonb),
  ('appuntamento_spostato', true, 'tutti', 5, 'Appuntamento spostato', 'Quando cambia giorno o ora di un appuntamento', array['nome', 'con', 'quando']::text[], '{"it": {"oggetto": "Appuntamento con {con} spostato a {quando}", "testo": "Ciao {nome},\n\nl''appuntamento con {con} è stato spostato: la nuova data è {quando}.", "pulsante": "Vedi l''appuntamento"}, "en": {"oggetto": "Appointment with {con} moved to {quando}", "testo": "Hi {nome},\n\nyour appointment with {con} has been moved: the new date is {quando}.", "pulsante": "See the appointment"}, "fr": {"oggetto": "Rendez-vous avec {con} déplacé au {quando}", "testo": "Bonjour {nome},\n\nle rendez-vous avec {con} a été déplacé : nouvelle date {quando}.", "pulsante": "Voir le rendez-vous"}, "ru": {"oggetto": "Встреча с {con} перенесена на {quando}", "testo": "Здравствуйте, {nome}!\n\nВстреча с {con} перенесена: новая дата — {quando}.", "pulsante": "Посмотреть встречу"}}'::jsonb),
  ('appuntamento_annullato', true, 'tutti', 6, 'Appuntamento annullato', 'Quando un appuntamento viene annullato', array['nome', 'con', 'quando']::text[], '{"it": {"oggetto": "Appuntamento annullato con {con}", "testo": "Ciao {nome},\n\nl''appuntamento con {con} di {quando} è stato annullato. Dalla tua area puoi fissarne un altro.", "pulsante": "Apri la mia area"}, "en": {"oggetto": "Appointment cancelled with {con}", "testo": "Hi {nome},\n\nyour appointment with {con} on {quando} has been cancelled. You can book another one from your area.", "pulsante": "Open my area"}, "fr": {"oggetto": "Rendez-vous annulé avec {con}", "testo": "Bonjour {nome},\n\nle rendez-vous avec {con} du {quando} a été annulé. Vous pouvez en fixer un autre depuis votre espace.", "pulsante": "Ouvrir mon espace"}, "ru": {"oggetto": "Встреча с {con} отменена", "testo": "Здравствуйте, {nome}!\n\nВстреча с {con} ({quando}) отменена. Новую можно назначить в кабинете.", "pulsante": "Открыть кабинет"}}'::jsonb),
  ('promemoria_appuntamento', false, 'tutti', 7, 'Promemoria appuntamento', '24 ore prima di ogni appuntamento', array['nome', 'con', 'quando']::text[], '{"it": {"oggetto": "Domani: appuntamento con {con}", "testo": "Ciao {nome},\n\nti ricordiamo l''appuntamento con {con}: {quando}.\n\nSe non puoi esserci, avvisa il prima possibile dalla tua area.", "pulsante": "Vedi l''appuntamento"}, "en": {"oggetto": "Tomorrow: appointment with {con}", "testo": "Hi {nome},\n\na reminder of your appointment with {con}: {quando}.\n\nIf you can''t make it, let us know as soon as possible from your area.", "pulsante": "See the appointment"}, "fr": {"oggetto": "Demain : rendez-vous avec {con}", "testo": "Bonjour {nome},\n\nnous vous rappelons votre rendez-vous avec {con} : {quando}.\n\nSi vous ne pouvez pas venir, prévenez au plus vite depuis votre espace.", "pulsante": "Voir le rendez-vous"}, "ru": {"oggetto": "Завтра: встреча с {con}", "testo": "Здравствуйте, {nome}!\n\nНапоминаем о встрече с {con}: {quando}.\n\nЕсли не сможете, предупредите как можно раньше через кабинет.", "pulsante": "Посмотреть встречу"}}'::jsonb),
  ('richiesta_accettata', true, 'clienti', 8, 'Richiesta accettata', 'Quando un professionista accetta la richiesta di una cliente', array['nome', 'con']::text[], '{"it": {"oggetto": "{con} ha accettato la tua richiesta", "testo": "Ciao {nome},\n\n{con} ha accettato la tua richiesta. Ora vedi i suoi contatti nella tua area e potete accordarvi direttamente.", "pulsante": "Vedi la richiesta"}, "en": {"oggetto": "{con} accepted your request", "testo": "Hi {nome},\n\n{con} accepted your request. You can now see their contact details in your area and agree everything directly.", "pulsante": "See the request"}, "fr": {"oggetto": "{con} a accepté votre demande", "testo": "Bonjour {nome},\n\n{con} a accepté votre demande. Ses coordonnées sont maintenant dans votre espace et vous pouvez vous organiser directement.", "pulsante": "Voir la demande"}, "ru": {"oggetto": "{con} принял(а) ваш запрос", "testo": "Здравствуйте, {nome}!\n\n{con} принял(а) ваш запрос. Контакты теперь видны в кабинете, и вы можете договориться напрямую.", "pulsante": "Посмотреть запрос"}}'::jsonb),
  ('richiesta_rifiutata', true, 'clienti', 9, 'Richiesta non accettata', 'Quando un professionista non può seguire la richiesta', array['nome', 'con']::text[], '{"it": {"oggetto": "{con} non può seguire la tua richiesta", "testo": "Ciao {nome},\n\n{con} in questo momento non può seguire la tua richiesta. Nella tua area trovi altri professionisti verificati a cui scrivere.", "pulsante": "Trova un altro professionista"}, "en": {"oggetto": "{con} can''t take on your request", "testo": "Hi {nome},\n\n{con} can''t take on your request right now. In your area you''ll find other verified professionals to write to.", "pulsante": "Find another professional"}, "fr": {"oggetto": "{con} ne peut pas donner suite à votre demande", "testo": "Bonjour {nome},\n\n{con} ne peut pas suivre votre demande pour le moment. Dans votre espace, vous trouverez d''autres professionnels vérifiés.", "pulsante": "Trouver un autre professionnel"}, "ru": {"oggetto": "{con} не может принять ваш запрос", "testo": "Здравствуйте, {nome}!\n\n{con} сейчас не может принять ваш запрос. В кабинете есть другие проверенные специалисты.", "pulsante": "Найти другого специалиста"}}'::jsonb),
  ('ticket_risposta', true, 'tutti', 10, 'Risposta dall''assistenza', 'Quando arriva una risposta a un messaggio di assistenza', array['nome', 'con', 'titolo']::text[], '{"it": {"oggetto": "Nuova risposta: {titolo}", "testo": "Ciao {nome},\n\nc''è una nuova risposta da {con} al tuo messaggio «{titolo}».", "pulsante": "Leggi la risposta"}, "en": {"oggetto": "New reply: {titolo}", "testo": "Hi {nome},\n\nthere''s a new reply from {con} to your message «{titolo}».", "pulsante": "Read the reply"}, "fr": {"oggetto": "Nouvelle réponse : {titolo}", "testo": "Bonjour {nome},\n\n{con} a répondu à votre message « {titolo} ».", "pulsante": "Lire la réponse"}, "ru": {"oggetto": "Новый ответ: {titolo}", "testo": "Здравствуйте, {nome}!\n\nНа ваше сообщение «{titolo}» пришёл ответ от {con}.", "pulsante": "Прочитать ответ"}}'::jsonb),
  ('candidatura_ricevuta', false, 'professionisti', 11, 'Candidatura ricevuta', 'Quando un professionista invia la candidatura', array['nome']::text[], '{"it": {"oggetto": "Abbiamo ricevuto la tua candidatura", "testo": "Gentile {nome},\n\ngrazie per esserti candidato su Nocanty. Verifichiamo l''iscrizione all''albo e ti scriviamo appena il profilo è approvato: di solito entro 2 giorni lavorativi.", "pulsante": "Vai alla mia area"}, "en": {"oggetto": "We''ve received your application", "testo": "Dear {nome},\n\nthank you for applying to Nocanty. We''ll verify your professional registration and write to you as soon as your profile is approved, usually within 2 working days.", "pulsante": "Go to my area"}, "fr": {"oggetto": "Nous avons bien reçu votre candidature", "testo": "Bonjour {nome},\n\nmerci pour votre candidature sur Nocanty. Nous vérifions votre inscription à l''ordre et vous écrivons dès que votre profil est validé, en général sous 2 jours ouvrés.", "pulsante": "Aller à mon espace"}, "ru": {"oggetto": "Мы получили вашу заявку", "testo": "Здравствуйте, {nome}!\n\nСпасибо за заявку на Nocanty. Мы проверим вашу регистрацию в реестре и напишем, как только профиль будет одобрен — обычно в течение 2 рабочих дней.", "pulsante": "Перейти в кабинет"}}'::jsonb),
  ('candidatura_verificato', true, 'professionisti', 12, 'Profilo approvato', 'Quando lo staff verifica l''iscrizione all''albo', array['nome']::text[], '{"it": {"oggetto": "Profilo verificato: attiva l''abbonamento", "testo": "Gentile {nome},\n\nabbiamo verificato la tua iscrizione all''albo. Attiva l''abbonamento e il tuo profilo comparirà subito alle persone che cercano un professionista.", "pulsante": "Attiva l''abbonamento"}, "en": {"oggetto": "Profile verified: activate your subscription", "testo": "Dear {nome},\n\nwe''ve verified your professional registration. Activate your subscription and your profile will immediately appear to people looking for a professional.", "pulsante": "Activate subscription"}, "fr": {"oggetto": "Profil vérifié : activez l''abonnement", "testo": "Bonjour {nome},\n\nnous avons vérifié votre inscription à l''ordre. Activez l''abonnement et votre profil apparaîtra aussitôt aux personnes qui cherchent un professionnel.", "pulsante": "Activer l''abonnement"}, "ru": {"oggetto": "Профиль проверен: активируйте подписку", "testo": "Здравствуйте, {nome}!\n\nМы проверили вашу регистрацию в реестре. Активируйте подписку, и ваш профиль сразу увидят те, кто ищет специалиста.", "pulsante": "Активировать подписку"}}'::jsonb),
  ('candidatura_rifiutato', true, 'professionisti', 13, 'Candidatura non approvata', 'Quando lo staff non approva la candidatura', array['nome']::text[], '{"it": {"oggetto": "La tua candidatura non è stata approvata", "testo": "Gentile {nome},\n\nnon siamo riusciti a verificare i dati della tua candidatura. Se pensi che sia un errore, rispondi a questa email e la ricontrolliamo insieme.", "pulsante": "Vai alla mia area"}, "en": {"oggetto": "Your application was not approved", "testo": "Dear {nome},\n\nwe were unable to verify your application details. If you think this is a mistake, reply to this email and we''ll check it again together.", "pulsante": "Go to my area"}, "fr": {"oggetto": "Votre candidature n''a pas été validée", "testo": "Bonjour {nome},\n\nnous n''avons pas pu vérifier les données de votre candidature. Si vous pensez qu''il s''agit d''une erreur, répondez à cet e-mail et nous la revérifierons ensemble.", "pulsante": "Aller à mon espace"}, "ru": {"oggetto": "Ваша заявка не одобрена", "testo": "Здравствуйте, {nome}!\n\nНам не удалось проверить данные вашей заявки. Если это ошибка, ответьте на это письмо, и мы проверим ещё раз.", "pulsante": "Перейти в кабинет"}}'::jsonb),
  ('richiesta_nuova', true, 'professionisti', 14, 'Nuova richiesta di contatto', 'Quando una cliente scrive a un professionista', array['nome', 'con']::text[], '{"it": {"oggetto": "Nuova richiesta da {con}", "testo": "Gentile {nome},\n\n{con} ti ha scritto da Nocanty. Rispondi dalla tua area: se accetti, vedrà i tuoi contatti.", "pulsante": "Leggi la richiesta"}, "en": {"oggetto": "New request from {con}", "testo": "Dear {nome},\n\n{con} has written to you through Nocanty. Reply from your area: if you accept, they''ll see your contact details.", "pulsante": "Read the request"}, "fr": {"oggetto": "Nouvelle demande de {con}", "testo": "Bonjour {nome},\n\n{con} vous a écrit via Nocanty. Répondez depuis votre espace : si vous acceptez, elle verra vos coordonnées.", "pulsante": "Lire la demande"}, "ru": {"oggetto": "Новый запрос от {con}", "testo": "Здравствуйте, {nome}!\n\n{con} написал(а) вам через Nocanty. Ответьте в кабинете: если примете запрос, клиент увидит ваши контакты.", "pulsante": "Прочитать запрос"}}'::jsonb),
  ('abbonamento_attivato', true, 'professionisti', 15, 'Abbonamento attivo', 'Quando un professionista paga l''abbonamento', array['nome', 'fino']::text[], '{"it": {"oggetto": "Abbonamento attivo fino al {fino}", "testo": "Gentile {nome},\n\ngrazie: il tuo abbonamento è attivo fino al {fino} e il tuo profilo è online.\n\nSegue fattura elettronica entro 15 giorni.", "pulsante": "Vedi il mio profilo"}, "en": {"oggetto": "Subscription active until {fino}", "testo": "Dear {nome},\n\nthank you: your subscription is active until {fino} and your profile is online.\n\nThe electronic invoice will follow within 15 days.", "pulsante": "See my profile"}, "fr": {"oggetto": "Abonnement actif jusqu''au {fino}", "testo": "Bonjour {nome},\n\nmerci : votre abonnement est actif jusqu''au {fino} et votre profil est en ligne.\n\nLa facture électronique suivra sous 15 jours.", "pulsante": "Voir mon profil"}, "ru": {"oggetto": "Подписка активна до {fino}", "testo": "Здравствуйте, {nome}!\n\nСпасибо: ваша подписка активна до {fino}, профиль опубликован.\n\nЭлектронный счёт будет выставлен в течение 15 дней.", "pulsante": "Мой профиль"}}'::jsonb),
  ('abbonamento_in_scadenza', false, 'professionisti', 16, 'Abbonamento in scadenza', '7 giorni prima della scadenza dell''abbonamento', array['nome', 'fino']::text[], '{"it": {"oggetto": "Il tuo abbonamento scade il {fino}", "testo": "Gentile {nome},\n\nil tuo abbonamento scade il {fino}. Rinnovalo per restare visibile alle persone che cercano un professionista.", "pulsante": "Rinnova l''abbonamento"}, "en": {"oggetto": "Your subscription expires on {fino}", "testo": "Dear {nome},\n\nyour subscription expires on {fino}. Renew it to stay visible to people looking for a professional.", "pulsante": "Renew subscription"}, "fr": {"oggetto": "Votre abonnement expire le {fino}", "testo": "Bonjour {nome},\n\nvotre abonnement expire le {fino}. Renouvelez-le pour rester visible auprès des personnes qui cherchent un professionnel.", "pulsante": "Renouveler l''abonnement"}, "ru": {"oggetto": "Ваша подписка заканчивается {fino}", "testo": "Здравствуйте, {nome}!\n\nВаша подписка заканчивается {fino}. Продлите её, чтобы оставаться видимым для клиентов.", "pulsante": "Продлить подписку"}}'::jsonb),
  ('acquisto_nuovo', true, 'staff', 17, 'Nuovo acquisto', 'Allo staff, quando una cliente paga', array['con', 'prodotto']::text[], '{"it": {"oggetto": "Nuovo acquisto di {con}: {prodotto}", "testo": "{con} ha acquistato «{prodotto}».", "pulsante": "Apri le vendite"}, "en": {"oggetto": "New purchase by {con}: {prodotto}", "testo": "{con} bought «{prodotto}».", "pulsante": "Open sales"}, "fr": {"oggetto": "Nouvel achat de {con} : {prodotto}", "testo": "{con} a acheté « {prodotto} ».", "pulsante": "Ouvrir les ventes"}, "ru": {"oggetto": "Новая покупка {con}: {prodotto}", "testo": "{con} купил(а) «{prodotto}».", "pulsante": "Открыть продажи"}}'::jsonb),
  ('candidatura_nuova', true, 'staff', 18, 'Nuova candidatura', 'Allo staff, quando arriva una candidatura da verificare', array['con']::text[], '{"it": {"oggetto": "Nuova candidatura da verificare: {con}", "testo": "{con} si è candidato come professionista: verifica l''iscrizione all''albo.", "pulsante": "Apri i professionisti"}, "en": {"oggetto": "New application to verify: {con}", "testo": "{con} applied as a professional: verify their registration.", "pulsante": "Open professionals"}, "fr": {"oggetto": "Nouvelle candidature à vérifier : {con}", "testo": "{con} a postulé comme professionnel : vérifiez son inscription.", "pulsante": "Ouvrir les professionnels"}, "ru": {"oggetto": "Новая заявка на проверку: {con}", "testo": "{con} подал(а) заявку специалиста: проверьте регистрацию.", "pulsante": "Открыть специалистов"}}'::jsonb),
  ('abbonamento_pagato', true, 'staff', 19, 'Abbonamento pagato', 'Allo staff, quando un professionista paga', array['con', 'importo']::text[], '{"it": {"oggetto": "Abbonamento pagato da {con} · {importo}", "testo": "{con} ha pagato l''abbonamento ({importo}).", "pulsante": "Apri la contabilità"}, "en": {"oggetto": "Subscription paid by {con} · {importo}", "testo": "{con} paid the subscription ({importo}).", "pulsante": "Open accounting"}, "fr": {"oggetto": "Abonnement payé par {con} · {importo}", "testo": "{con} a payé l''abonnement ({importo}).", "pulsante": "Ouvrir la comptabilité"}, "ru": {"oggetto": "Подписка оплачена: {con} · {importo}", "testo": "{con} оплатил(а) подписку ({importo}).", "pulsante": "Открыть бухгалтерию"}}'::jsonb),
  ('ticket_nuovo', true, 'staff', 20, 'Nuovo messaggio di assistenza', 'Allo staff (e conferma alla cliente) quando arriva un messaggio di assistenza', array['nome', 'titolo']::text[], '{"it": {"oggetto": "Messaggio di assistenza: {titolo}", "testo": "Abbiamo ricevuto il messaggio «{titolo}». Rispondiamo il prima possibile.", "pulsante": "Apri l''assistenza"}, "en": {"oggetto": "Support message: {titolo}", "testo": "We''ve received the message «{titolo}». We''ll reply as soon as possible.", "pulsante": "Open support"}, "fr": {"oggetto": "Message d''assistance : {titolo}", "testo": "Nous avons bien reçu le message « {titolo} ». Nous répondons au plus vite.", "pulsante": "Ouvrir l''assistance"}, "ru": {"oggetto": "Сообщение в поддержку: {titolo}", "testo": "Мы получили сообщение «{titolo}». Ответим как можно скорее.", "pulsante": "Открыть поддержку"}}'::jsonb),
  ('bozza_da_approvare', true, 'staff', 21, 'Articolo da approvare', 'Allo staff, quando Claude prepara un articolo', array['titolo', 'quando']::text[], '{"it": {"oggetto": "Articolo da approvare: «{titolo}»", "testo": "C''è un articolo da approvare: «{titolo}». Uscita prevista: {quando}.", "pulsante": "Leggi e approva"}, "en": {"oggetto": "Article to approve: «{titolo}»", "testo": "There''s an article to approve: «{titolo}». Planned for {quando}.", "pulsante": "Read and approve"}, "fr": {"oggetto": "Article à valider : « {titolo} »", "testo": "Un article est à valider : « {titolo} ». Publication prévue : {quando}.", "pulsante": "Lire et valider"}, "ru": {"oggetto": "Статья на одобрение: «{titolo}»", "testo": "Есть статья на одобрение: «{titolo}». Выход: {quando}.", "pulsante": "Прочитать и одобрить"}}'::jsonb),
  ('newsletter_da_approvare', true, 'staff', 22, 'Newsletter da approvare', 'Allo staff, quando Claude prepara la newsletter', array['titolo', 'quando']::text[], '{"it": {"oggetto": "Newsletter da approvare: «{titolo}»", "testo": "La newsletter «{titolo}» è pronta da approvare. Invio previsto: {quando}.", "pulsante": "Apri e approva"}, "en": {"oggetto": "Newsletter to approve: «{titolo}»", "testo": "The newsletter «{titolo}» is ready for approval. Planned for {quando}.", "pulsante": "Open and approve"}, "fr": {"oggetto": "Newsletter à valider : « {titolo} »", "testo": "La newsletter « {titolo} » est prête à valider. Envoi prévu : {quando}.", "pulsante": "Ouvrir et valider"}, "ru": {"oggetto": "Рассылка на одобрение: «{titolo}»", "testo": "Рассылка «{titolo}» готова к одобрению. Отправка: {quando}.", "pulsante": "Открыть и одобрить"}}'::jsonb)
on conflict (evento) do update set gruppo = excluded.gruppo, ordine = excluded.ordine, titolo = excluded.titolo,
  quando = excluded.quando, variabili = excluded.variabili, testi_suggeriti = excluded.testi_suggeriti;

-- ── Nuovi eventi ─────────────────────────────────────────────
-- Benvenuta: alla nuova iscritta
create or replace function public.df_notifica_benvenuto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.role in ('cliente', 'utente') then perform public.df_notifica(new.id, 'benvenuto', '{}'::jsonb, '/dashboard/cliente'); end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_notifica_benvenuto on public.profiles;
create trigger df_notifica_benvenuto after insert on public.profiles for each row execute function public.df_notifica_benvenuto();

-- Candidatura ricevuta: conferma al professionista (in più all'avviso allo staff)
create or replace function public.df_notifiche_candidature() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if tg_op = 'INSERT' then
      perform public.df_notifica_admin('candidatura_nuova', jsonb_build_object('con', public.df_nome(new.profile_id)), '/dashboard/admin/professionisti');
      perform public.df_notifica(new.profile_id, 'candidatura_ricevuta', '{}'::jsonb, '/dashboard/professionista');
    elsif new.stato_verifica is distinct from old.stato_verifica and new.stato_verifica in ('verificato', 'rifiutato') then
      perform public.df_notifica(new.profile_id, 'candidatura_' || new.stato_verifica, '{}'::jsonb, '/dashboard/professionista/abbonamento');
    end if;
  exception when others then null;
  end;
  return new;
end $$;

-- Promemoria 24 ore prima dell'appuntamento e abbonamento in scadenza fra 7 giorni (ogni 10 minuti)
create or replace function public.df_promemoria_email() returns void
language plpgsql security definer set search_path = public as $$
declare a record; p record; v_quando text; v_prof uuid;
begin
  if exists (select 1 from public.email_automatiche where evento = 'promemoria_appuntamento' and attiva) then
    for a in select * from public.appuntamenti
             where stato = 'confermato' and data_ora_inizio between now() + interval '23 hours' and now() + interval '24 hours'
               and not exists (select 1 from public.notifiche_utente n where n.tipo = 'promemoria_appuntamento' and n.dati->>'app' = appuntamenti.id::text) loop
      v_quando := to_char(a.data_ora_inizio at time zone 'Europe/Zurich', 'YYYY-MM-DD"T"HH24:MI');
      perform public.df_notifica(a.cliente_id, 'promemoria_appuntamento',
        jsonb_build_object('app', a.id, 'quando', v_quando, 'con', coalesce(public.df_nome_prof(a.professionista_id), 'Olga Gorobets')), '/dashboard/cliente');
      if a.professionista_id is not null then
        select profile_id into v_prof from public.professionisti where id = a.professionista_id;
        perform public.df_notifica(v_prof, 'promemoria_appuntamento', jsonb_build_object('app', a.id, 'quando', v_quando, 'con', public.df_nome(a.cliente_id)), '/dashboard/professionista/calendario');
      end if;
    end loop;
  end if;
  if exists (select 1 from public.email_automatiche where evento = 'abbonamento_in_scadenza' and attiva) then
    for p in select * from public.professionisti
             where abbonamento_stato = 'attivo' and abbonamento_scadenza between now() + interval '6 days' and now() + interval '7 days'
               and not exists (select 1 from public.notifiche_utente n where n.profile_id = professionisti.profile_id and n.tipo = 'abbonamento_in_scadenza'
                               and n.dati->>'fino' = to_char(professionisti.abbonamento_scadenza at time zone 'Europe/Zurich', 'YYYY-MM-DD')) loop
      perform public.df_notifica(p.profile_id, 'abbonamento_in_scadenza',
        jsonb_build_object('fino', to_char(p.abbonamento_scadenza at time zone 'Europe/Zurich', 'YYYY-MM-DD')), '/dashboard/professionista/abbonamento');
    end loop;
  end if;
end $$;
revoke all on function public.df_promemoria_email() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'email-promemoria';
select cron.schedule('email-promemoria', '*/10 * * * *', $$select public.df_promemoria_email()$$);

