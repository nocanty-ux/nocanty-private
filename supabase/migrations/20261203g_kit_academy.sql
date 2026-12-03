-- Nocanty — marketing per i professionisti, formati dei post, account di prova (23 novembre 2026)
-- 1. Contatti dei professionisti (solo con consenso, o invito personale)  2. Email di benvenuto e invito personale
-- 3. Invita un collega (mesi gratis)  4. Campagne a pagamento con link tracciato  5. Newsletter per i professionisti
-- 6. Formati dei post (impostazioni)  7. Numeri per l'IA  8. Account «di prova» visibili solo tra loro

-- ── 1. Contatti dei professionisti ─────────────────────────────────────────────
create table if not exists public.contatti_pro (
  id               uuid primary key default gen_random_uuid(),
  email            text not null unique,
  nome             text,
  cognome          text,
  categoria        text,
  citta            text,
  lingua           text not null default 'it',
  fonte            text not null check (fonte in ('sito', 'lista', 'personale')),
  fonte_dettaglio  text,                       -- fornitore della lista, o chi ha fatto l'invito personale
  consenso_il      timestamptz,                -- obbligatorio per sito e lista; vuoto per l'invito personale
  consenso_prova   text,                       -- come è stato dato (modulo del sito, lista del fornitore…)
  messaggio        text,                       -- testo dell'invito personale
  stato            text not null default 'nuovo' check (stato in ('nuovo', 'in_serie', 'invitato', 'iscritto', 'abbonato', 'disiscritto', 'rimbalzata')),
  serie_passo      int not null default 0,
  invito_inviato_il timestamptz,
  ultimo_invio_il  timestamptz,
  iscritto_il      timestamptz,
  campagna         text,
  token            text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  creato_da        uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  constraint contatti_pro_consenso check (fonte = 'personale' or consenso_il is not null)
);
alter table public.contatti_pro enable row level security;
create policy contatti_pro_marketing on public.contatti_pro for select to authenticated using (public.df_ha_permesso('marketing'));
create policy contatti_pro_elimina on public.contatti_pro for delete to authenticated using (public.df_ha_permesso('marketing'));

-- Dal sito (pagina Diventa professionista): «Voglio ricevere informazioni», solo con il consenso spuntato
create or replace function public.contatti_pro_iscrivi(p_email text, p_nome text, p_cognome text, p_categoria text, p_citta text,
  p_lingua text, p_consenso boolean, p_origine jsonb default '{}') returns boolean
language plpgsql security definer set search_path = public as $$
declare v_email text := lower(trim(p_email));
begin
  if not coalesce(p_consenso, false) then raise exception 'Serve il consenso'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then raise exception 'Email non valida'; end if;
  if exists (select 1 from public.profiles where lower(email) = v_email) then return true; end if;  -- già iscritto: niente email
  insert into public.contatti_pro (email, nome, cognome, categoria, citta, lingua, fonte, consenso_il, consenso_prova, campagna)
  values (v_email, left(p_nome, 80), left(p_cognome, 80), left(p_categoria, 30), left(p_citta, 80),
          case when p_lingua in ('it', 'en') then p_lingua else 'it' end, 'sito', now(),
          'Modulo «Voglio ricevere informazioni» su www.nocanty.com/diventa-professionista', left(p_origine ->> 'campagna', 100))
  on conflict (email) do update set
    consenso_il = now(), consenso_prova = excluded.consenso_prova,
    stato = case when contatti_pro.stato in ('disiscritto', 'invitato') then 'nuovo' else contatti_pro.stato end,
    serie_passo = case when contatti_pro.stato in ('disiscritto', 'invitato') then 0 else contatti_pro.serie_passo end,
    fonte = case when contatti_pro.fonte = 'personale' then 'sito' else contatti_pro.fonte end;
  return true;
end $$;
revoke all on function public.contatti_pro_iscrivi(text, text, text, text, text, text, boolean, jsonb) from public;
grant execute on function public.contatti_pro_iscrivi(text, text, text, text, text, text, boolean, jsonb) to anon, authenticated;

-- Lista con consenso (CSV): colonne email, nome, cognome, categoria, città, data del consenso. Senza data la riga si scarta.
create or replace function public.contatti_pro_importa(p_csv text, p_fornitore text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare righe text[]; sep text; intest text[]; r text; c text[]; i int;
        k_email int; k_nome int; k_cognome int; k_cat int; k_citta int; k_cons int;
        v_email text; v_cons timestamptz; ok int := 0; no int := 0;
begin
  if not public.df_ha_permesso('marketing') then raise exception 'Non hai il permesso Marketing'; end if;
  if coalesce(trim(p_fornitore), '') = '' then raise exception 'Scrivi da chi arriva la lista'; end if;
  righe := regexp_split_to_array(replace(coalesce(p_csv, ''), E'\r', ''), E'\n');
  if array_length(righe, 1) < 2 then raise exception 'Il file è vuoto'; end if;
  sep := case when position(';' in righe[1]) > 0 then ';' else ',' end;
  intest := string_to_array(lower(translate(replace(righe[1], '"', ''), 'àèéìòù', 'aeeiou')), sep);
  for i in 1 .. array_length(intest, 1) loop
    intest[i] := trim(intest[i]);
    if intest[i] like '%mail%' then k_email := i;
    elsif intest[i] like '%cognome%' or intest[i] like '%last%' then k_cognome := i;
    elsif intest[i] like '%nome%' or intest[i] like '%first%' then k_nome := i;
    elsif intest[i] like '%categ%' or intest[i] like '%profess%' then k_cat := i;
    elsif intest[i] like '%citta%' or intest[i] like '%city%' then k_citta := i;
    elsif intest[i] like '%consens%' or intest[i] like '%consent%' then k_cons := i;
    end if;
  end loop;
  if k_email is null or k_cons is null then raise exception 'Servono almeno le colonne «email» e «data del consenso»'; end if;
  for i in 2 .. array_length(righe, 1) loop
    r := trim(righe[i]);
    continue when r = '';
    c := string_to_array(replace(r, '"', ''), sep);
    v_email := lower(trim(c[k_email]));
    begin v_cons := nullif(trim(c[k_cons]), '')::timestamptz; exception when others then v_cons := null; end;
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or v_cons is null or v_cons > now()
       or exists (select 1 from public.profiles where lower(email) = v_email)
       or exists (select 1 from public.contatti_pro where email = v_email) then
      no := no + 1; continue;
    end if;
    insert into public.contatti_pro (email, nome, cognome, categoria, citta, fonte, fonte_dettaglio, consenso_il, consenso_prova, creato_da)
    values (v_email, left(trim(c[k_nome]), 80), left(trim(c[k_cognome]), 80), lower(left(trim(c[k_cat]), 30)), left(trim(c[k_citta]), 80),
            'lista', left(trim(p_fornitore), 120), v_cons, 'Lista con consenso fornita da ' || left(trim(p_fornitore), 120), auth.uid());
    ok := ok + 1;
  end loop;
  return jsonb_build_object('importati', ok, 'scartati', no);
end $$;
revoke all on function public.contatti_pro_importa(text, text) from public, anon;
grant execute on function public.contatti_pro_importa(text, text) to authenticated;

-- Invito personale: una sola email, a una persona che lo staff conosce; poi più nulla
create or replace function public.contatti_pro_invita(p_dati jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_email text := lower(trim(p_dati ->> 'email')); v_id uuid;
begin
  if not public.df_ha_permesso('marketing') then raise exception 'Non hai il permesso Marketing'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Email non valida'; end if;
  if exists (select 1 from public.profiles where lower(email) = v_email) then raise exception 'È già iscritto alla piattaforma'; end if;
  if exists (select 1 from public.contatti_pro where email = v_email and stato = 'disiscritto') then raise exception 'Questa persona ha chiesto di non ricevere più email'; end if;
  if exists (select 1 from public.contatti_pro where email = v_email) then raise exception 'È già tra i contatti'; end if;
  insert into public.contatti_pro (email, nome, cognome, categoria, fonte, fonte_dettaglio, messaggio, stato, creato_da)
  values (v_email, left(p_dati ->> 'nome', 80), left(p_dati ->> 'cognome', 80), left(p_dati ->> 'categoria', 30), 'personale',
          'invitato da ' || coalesce(nullif(public.df_nome(auth.uid()), ''), 'staff'), left(p_dati ->> 'messaggio', 1500), 'invitato', auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.contatti_pro_invita(jsonb) from public, anon;
grant execute on function public.contatti_pro_invita(jsonb) to authenticated;

-- Il link «Non voglio più riceverla» vale anche per i contatti dei professionisti
create or replace function public.newsletter_disiscrivi(p_token text) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int; m int; k int;
begin
  if length(coalesce(p_token, '')) <> 64 then return false; end if;
  update public.profiles set newsletter = false, newsletter_consenso_il = null where newsletter_token = p_token;
  get diagnostics n = row_count;
  update public.contatti_email set newsletter = false, newsletter_consenso_il = null where newsletter_token = p_token;
  get diagnostics m = row_count;
  update public.contatti_pro set stato = 'disiscritto' where token = p_token and stato not in ('iscritto', 'abbonato');
  get diagnostics k = row_count;
  return n + m + k > 0;
end $$;
grant execute on function public.newsletter_disiscrivi(text) to anon, authenticated;

-- Quando un contatto si iscrive (stessa email) le email di benvenuto si fermano da sole
create or replace function public.df_contatto_pro_iscritto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    update public.contatti_pro set stato = 'iscritto', iscritto_il = now()
     where email = lower(new.email) and stato not in ('iscritto', 'abbonato');
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_contatto_pro_iscritto on public.profiles;
create trigger df_contatto_pro_iscritto after insert or update of email on public.profiles for each row execute function public.df_contatto_pro_iscritto();

-- ── 3. Invita un collega ───────────────────────────────────────────────────────
-- Il professionista invitato non riceve lo sconto delle clienti: si segna solo chi l'ha invitato
create or replace function public.df_invito_alla_iscrizione() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_codice text; v_chi uuid; v_pro boolean; p int;
begin
  begin
    select upper(trim(raw_user_meta_data ->> 'invito')), raw_user_meta_data ? 'registrazione_professionista' into v_codice, v_pro from auth.users where id = new.id;
    if coalesce(v_codice, '') = '' then return new; end if;
    select id into v_chi from public.profiles where codice_invito = v_codice and id <> new.id;
    if v_chi is null then return new; end if;
    update public.profiles set invitata_da = v_chi where id = new.id and invitata_da is null;
    if v_pro then return new; end if;
    p := public.df_impostazione_int('passaparola_sconto_amica', 10);
    if p > 0 then insert into public.premi (profile_id, percentuale, motivo, amica_id, descrizione) values (new.id, p, 'invito_ricevuto', v_chi, 'Sconto di benvenuto'); end if;
  exception when others then null;
  end;
  return new;
end $$;

create table if not exists public.premi_colleghi (
  id           uuid primary key default gen_random_uuid(),
  invitante_id uuid not null references public.profiles(id) on delete cascade,
  invitato_id  uuid not null unique references public.profiles(id) on delete cascade,
  mesi         int not null,
  created_at   timestamptz not null default now()
);
alter table public.premi_colleghi enable row level security;
create policy premi_colleghi_leggi on public.premi_colleghi for select to authenticated using (invitante_id = auth.uid() or public.df_ha_permesso('marketing'));

-- Primo pagamento dell'abbonamento del collega: mesi gratis a chi l'ha invitato (se è un professionista) + contatto «abbonato»
create or replace function public.df_premio_collega() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_prof uuid; v_chi uuid; v_mesi int;
begin
  begin
    select profile_id into v_prof from public.professionisti where id = new.professionista_id;
    update public.contatti_pro set stato = 'abbonato', iscritto_il = coalesce(iscritto_il, now())
     where email = (select lower(email) from public.profiles where id = v_prof);
    if exists (select 1 from public.abbonamenti_pagamenti where professionista_id = new.professionista_id and id <> new.id) then return new; end if;
    select invitata_da into v_chi from public.profiles where id = v_prof;
    if v_chi is null or not exists (select 1 from public.professionisti where profile_id = v_chi) then return new; end if;
    if exists (select 1 from public.premi_colleghi where invitato_id = v_prof) then return new; end if;
    v_mesi := public.df_impostazione_int('pro_invito_mesi_gratis', 1);
    if v_mesi <= 0 then return new; end if;
    perform set_config('df.sistema', 'on', true);
    update public.professionisti set abbonamento_scadenza = greatest(coalesce(abbonamento_scadenza, now()), now()) + make_interval(months => v_mesi)
     where profile_id = v_chi and abbonamento_stato = 'attivo';
    insert into public.premi_colleghi (invitante_id, invitato_id, mesi) values (v_chi, v_prof, v_mesi);
    perform public.df_notifica(v_chi, 'premio_collega', jsonb_build_object('con', public.df_nome(v_prof), 'mesi', v_mesi::text), '/dashboard/professionista/abbonamento');
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_premio_collega on public.abbonamenti_pagamenti;
create trigger df_premio_collega after insert on public.abbonamenti_pagamenti for each row execute function public.df_premio_collega();

-- Per lo staff: chi ha invitato chi
create or replace view public.v_inviti_colleghi as
select p.id, p.created_at,
       public.df_nome_prof((select id from public.professionisti where profile_id = p.invitata_da)) as invitante_nome,
       coalesce(public.df_nome_prof(pr.id), public.df_nome(p.id)) as invitato_nome,
       case when pr.abbonamento_stato = 'attivo' then 'abbonato' else 'iscritto' end as stato,
       coalesce((select mesi from public.premi_colleghi pc where pc.invitato_id = p.id), 0) as mesi_regalati
  from public.profiles p
  join public.professionisti pr on pr.profile_id = p.id
 where p.invitata_da is not null
   and exists (select 1 from public.professionisti x where x.profile_id = p.invitata_da)
   and public.df_ha_permesso('marketing');
grant select on public.v_inviti_colleghi to authenticated;

-- Per il professionista: il suo link e i suoi numeri (area riservata → Invita un collega)
create or replace function public.mio_invito_colleghi() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'codice', (select codice_invito from public.profiles where id = auth.uid()),
    'mesi', public.df_impostazione_int('pro_invito_mesi_gratis', 1),
    'invitati', (select count(*) from public.profiles p join public.professionisti pr on pr.profile_id = p.id where p.invitata_da = auth.uid()),
    'abbonati', (select count(*) from public.profiles p join public.professionisti pr on pr.profile_id = p.id where p.invitata_da = auth.uid() and pr.abbonamento_stato = 'attivo'),
    'mesi_ricevuti', (select coalesce(sum(mesi), 0) from public.premi_colleghi where invitante_id = auth.uid()))
$$;
revoke all on function public.mio_invito_colleghi() from public, anon;
grant execute on function public.mio_invito_colleghi() to authenticated;

-- ── 4. Campagne a pagamento (LinkedIn, Google, Facebook) con link tracciato ───
create table if not exists public.campagne_pubblicita (
  id               uuid primary key default gen_random_uuid(),
  nome             text not null,
  codice           text not null unique,
  piattaforma      text not null check (piattaforma in ('linkedin', 'google', 'facebook')),
  pubblico         text,
  titolo_annuncio  text,
  testo_annuncio   text,
  stato            text not null default 'bozza' check (stato in ('bozza', 'attiva', 'finita')),
  spesa            numeric(10, 2),
  creato_da        uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now()
);
alter table public.campagne_pubblicita enable row level security;
create policy campagne_pubblicita_marketing on public.campagne_pubblicita for all to authenticated
  using (public.df_ha_permesso('marketing')) with check (public.df_ha_permesso('marketing'));

create table if not exists public.visite_campagne (
  giorno   date not null,
  campagna text not null,
  visite   int not null default 0,
  primary key (giorno, campagna)
);
alter table public.visite_campagne enable row level security;
create policy visite_campagne_admin on public.visite_campagne for select using (public.df_is_admin());

create or replace function public.registra_visita_campagna(p_campagna text) returns void
language plpgsql security definer set search_path = public as $$
declare v text := lower(left(regexp_replace(coalesce(p_campagna, ''), '[^a-zA-Z0-9_-]', '', 'g'), 100));
begin
  if v = '' then return; end if;
  insert into public.visite_campagne (giorno, campagna, visite) values ((now() at time zone 'Europe/Zurich')::date, v, 1)
  on conflict (giorno, campagna) do update set visite = visite_campagne.visite + 1;
end $$;
grant execute on function public.registra_visita_campagna(text) to anon, authenticated;

create or replace function public.campagna_pubblicita_crea(p_dati jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_cod text;
begin
  if not public.df_ha_permesso('marketing') then raise exception 'Non hai il permesso Marketing'; end if;
  if coalesce(trim(p_dati ->> 'nome'), '') = '' then raise exception 'Scrivi il nome della campagna'; end if;
  v_cod := left(trim(both '-' from regexp_replace(lower(translate(p_dati ->> 'nome', 'àèéìòù', 'aeeiou')), '[^a-z0-9]+', '-', 'g')), 50);
  if exists (select 1 from public.campagne_pubblicita where codice = v_cod) then v_cod := v_cod || '-' || substr(md5(random()::text), 1, 4); end if;
  insert into public.campagne_pubblicita (nome, codice, piattaforma, pubblico, spesa, creato_da)
  values (left(p_dati ->> 'nome', 120), v_cod, coalesce(nullif(p_dati ->> 'piattaforma', ''), 'linkedin'), left(p_dati ->> 'pubblico', 200),
          nullif(p_dati ->> 'spesa', '')::numeric, auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.campagna_pubblicita_crea(jsonb) from public, anon;
grant execute on function public.campagna_pubblicita_crea(jsonb) to authenticated;

create or replace view public.v_campagne_pubblicita as
select c.*,
       'https://www.nocanty.com/diventa-professionista?utm_source=' || c.piattaforma || '&utm_medium=cpc&utm_campaign=' || c.codice as link,
       (select coalesce(sum(v.visite), 0) from public.visite_campagne v where v.campagna = c.codice) as visite,
       (select count(*) from public.iscrizioni_origine i where i.campagna = c.codice and i.tipo = 'professionista') as iscritti,
       (select count(*) from public.iscrizioni_origine i join public.professionisti pr on pr.profile_id = i.profile_id
         where i.campagna = c.codice and pr.abbonamento_stato = 'attivo') as abbonati
  from public.campagne_pubblicita c
 where public.df_ha_permesso('marketing');
grant select on public.v_campagne_pubblicita to authenticated;

-- ── 5. Newsletter per i contatti dei professionisti ────────────────────────────
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid = 'public.campagne_email'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%destinatari%'
  loop execute format('alter table public.campagne_email drop constraint %I', c.conname); end loop;
end $$;
alter table public.campagne_email add constraint campagne_email_destinatari_check check (destinatari in ('clienti', 'professionisti', 'tutti', 'contatti_pro'));

-- ── 2. Email: benvenuto ai professionisti (4), invito personale, premio collega ──
insert into public.email_automatiche (evento, attiva, gruppo, ordine, titolo, quando, variabili, testi_suggeriti) values
 ('pro_serie_1', true, 'serie_pro', 1, 'Benvenuto: come funziona Nocanty', 'Subito, quando un professionista lascia l''email sul sito o arriva da una lista con consenso', array['nome']::text[], $j${
  "it": {"oggetto": "{nome}, ecco come funziona Nocanty", "testo": "Buongiorno {nome},\n\ngrazie per l'interesse. Nocanty è la piattaforma che accompagna le donne che si separano in Italia, molte delle quali straniere, e le mette in contatto con professionisti verificati: avvocati, mediatori familiari, psicologi, periti, investigatori, traduttori giurati e coach.\n\nCome funziona per lei: crea il profilo, lo verifichiamo (iscrizione all'albo o al registro), pubblica i suoi prezzi per le cause più comuni e riceve le richieste delle clienti iscritte. La prestazione la concorda e la fattura direttamente lei.\n\nNei prossimi giorni le racconto chi sono le clienti e cosa cercano.\n\nOlga, fondatrice di Nocanty", "pulsante": "Scopri come funziona"},
  "en": {"oggetto": "{nome}, here is how Nocanty works", "testo": "Dear {nome},\n\nthank you for your interest. Nocanty is the platform that supports women going through a separation in Italy, many of them foreigners, and connects them with verified professionals: lawyers, family mediators, psychologists, experts, investigators, sworn translators and coaches.\n\nHow it works for you: you create your profile, we verify it (registration with your professional body), you publish your prices for the most common cases and receive requests from registered clients. You agree and invoice your service directly.\n\nIn the coming days I'll tell you who the clients are and what they look for.\n\nOlga, founder of Nocanty", "pulsante": "See how it works"},
  "fr": {"oggetto": "{nome}, voici comment fonctionne Nocanty", "testo": "Bonjour {nome},\n\nmerci de votre intérêt. Nocanty est la plateforme qui accompagne les femmes qui se séparent en Italie, dont beaucoup d'étrangères, et les met en relation avec des professionnels vérifiés : avocats, médiateurs familiaux, psychologues, experts, détectives, traducteurs assermentés et coachs.\n\nPour vous : vous créez votre profil, nous le vérifions (inscription à l'ordre ou au registre), vous publiez vos tarifs pour les cas les plus courants et recevez les demandes des clientes inscrites. Vous convenez et facturez la prestation directement.\n\nDans les prochains jours, je vous présente les clientes et ce qu'elles recherchent.\n\nOlga, fondatrice de Nocanty", "pulsante": "Découvrir"},
  "ru": {"oggetto": "{nome}, как работает Nocanty", "testo": "Здравствуйте, {nome}!\n\nСпасибо за интерес. Nocanty — платформа, которая сопровождает женщин, расстающихся в Италии (многие из них иностранки), и связывает их с проверенными специалистами: адвокатами, семейными медиаторами, психологами, экспертами, детективами, присяжными переводчиками и коучами.\n\nКак это работает для вас: вы создаёте профиль, мы его проверяем (членство в профессиональной коллегии или реестре), вы публикуете цены на типовые дела и получаете запросы от зарегистрированных клиенток. Услугу вы согласовываете и оформляете напрямую.\n\nВ ближайшие дни расскажу, кто наши клиентки и что они ищут.\n\nОльга, основательница Nocanty", "pulsante": "Узнать подробнее"}}$j$::jsonb),
 ('pro_serie_2', true, 'serie_pro', 2, 'Chi sono le clienti e cosa cercano', '3 giorni dopo la prima', array['nome']::text[], $j${
  "it": {"oggetto": "Chi sono le donne che cercano un professionista su Nocanty", "testo": "Buongiorno {nome},\n\nle nostre clienti sono donne che stanno affrontando una separazione o un divorzio in Italia. Molte vivono qui ma non sono italiane: cercano qualcuno che spieghi le cose con chiarezza, con prezzi definiti prima di iniziare.\n\nArrivano da noi dopo aver letto le nostre guide e, spesso, dopo una consulenza con me: quando contattano un professionista sanno già cosa chiedere.\n\nPer questo chiediamo a ogni professionista di indicare i prezzi per le cause più comuni: è la cosa che le clienti apprezzano di più.\n\nOlga", "pulsante": "Crea il tuo profilo"},
  "en": {"oggetto": "Who are the women looking for a professional on Nocanty", "testo": "Dear {nome},\n\nour clients are women facing a separation or divorce in Italy. Many live here but are not Italian: they look for someone who explains things clearly, with prices defined before starting.\n\nThey come to us after reading our guides and often after a consultation with me: when they contact a professional they already know what to ask.\n\nThat's why we ask every professional to state prices for the most common cases: it's what clients value most.\n\nOlga", "pulsante": "Create your profile"},
  "fr": {"oggetto": "Qui sont les femmes qui cherchent un professionnel sur Nocanty", "testo": "Bonjour {nome},\n\nnos clientes sont des femmes qui traversent une séparation ou un divorce en Italie. Beaucoup vivent ici sans être italiennes : elles cherchent quelqu'un qui explique clairement, avec des prix définis avant de commencer.\n\nElles arrivent après avoir lu nos guides et souvent après une consultation avec moi : quand elles contactent un professionnel, elles savent déjà quoi demander.\n\nC'est pourquoi nous demandons à chaque professionnel d'indiquer ses tarifs pour les cas les plus courants : c'est ce que les clientes apprécient le plus.\n\nOlga", "pulsante": "Créer mon profil"},
  "ru": {"oggetto": "Кто ищет специалиста на Nocanty", "testo": "Здравствуйте, {nome}!\n\nНаши клиентки — женщины, которые проходят через расставание или развод в Италии. Многие живут здесь, но не итальянки: им нужен тот, кто всё ясно объяснит и назовёт цену до начала работы.\n\nОни приходят к нам после наших руководств, часто после консультации со мной: обращаясь к специалисту, они уже знают, что спросить.\n\nПоэтому мы просим каждого специалиста указать цены на типовые дела — это клиентки ценят больше всего.\n\nОльга", "pulsante": "Создать профиль"}}$j$::jsonb),
 ('pro_serie_3', true, 'serie_pro', 3, 'Quanto costa e cosa ottieni', '7 giorni dopo la prima', array['nome']::text[], $j${
  "it": {"oggetto": "Quanto costa essere su Nocanty", "testo": "Buongiorno {nome},\n\nla candidatura è gratuita. Dopo la verifica dell'iscrizione all'albo, l'abbonamento costa 49 € al mese oppure 490 € all'anno (due mesi in regalo).\n\nCosa ottiene: un profilo con foto, presentazione e prezzi, visibile alle clienti iscritte della sua categoria; le richieste di contatto direttamente nella sua area; la possibilità di essere segnalato da me alle clienti che seguo nel percorso.\n\nLa prestazione la concorda e la fattura lei, direttamente con la cliente.\n\nOlga", "pulsante": "Candidati gratis"},
  "en": {"oggetto": "How much it costs to be on Nocanty", "testo": "Dear {nome},\n\napplying is free. After we verify your professional registration, the subscription costs €49 per month or €490 per year (two months free).\n\nWhat you get: a profile with photo, introduction and prices, visible to registered clients in your category; contact requests directly in your area; the chance to be recommended by me to the clients I follow.\n\nYou agree and invoice your service directly with the client.\n\nOlga", "pulsante": "Apply for free"},
  "fr": {"oggetto": "Combien coûte la présence sur Nocanty", "testo": "Bonjour {nome},\n\nla candidature est gratuite. Après vérification de votre inscription à l'ordre, l'abonnement coûte 49 € par mois ou 490 € par an (deux mois offerts).\n\nCe que vous obtenez : un profil avec photo, présentation et tarifs, visible par les clientes inscrites de votre catégorie ; les demandes de contact dans votre espace ; la possibilité d'être recommandé par moi aux clientes que j'accompagne.\n\nVous convenez et facturez la prestation directement avec la cliente.\n\nOlga", "pulsante": "Candidater gratuitement"},
  "ru": {"oggetto": "Сколько стоит участие в Nocanty", "testo": "Здравствуйте, {nome}!\n\nЗаявка бесплатная. После проверки членства в коллегии подписка стоит 49 € в месяц или 490 € в год (два месяца в подарок).\n\nЧто вы получаете: профиль с фото, описанием и ценами, который видят зарегистрированные клиентки вашей категории; запросы прямо в личном кабинете; возможность моей рекомендации клиенткам, которых я сопровождаю.\n\nУслугу вы согласовываете и оформляете напрямую с клиенткой.\n\nОльга", "pulsante": "Подать заявку бесплатно"}}$j$::jsonb),
 ('pro_serie_4', true, 'serie_pro', 4, 'Ultimo invito', '14 giorni dopo la prima, se non si è ancora iscritto (poi più nulla)', array['nome']::text[], $j${
  "it": {"oggetto": "{nome}, un ultimo messaggio da parte mia", "testo": "Buongiorno {nome},\n\nquesto è l'ultimo messaggio di benvenuto che le mando. Se vorrà unirsi a noi, la candidatura resta gratuita e la verifichiamo di solito entro due giorni lavorativi.\n\nOgni settimana nuove donne si iscrivono cercando professionisti seri e con prezzi chiari: mi farebbe piacere poterle indicare anche il suo nome.\n\nUn caro saluto,\nOlga", "pulsante": "Candidati gratis"},
  "en": {"oggetto": "{nome}, one last message from me", "testo": "Dear {nome},\n\nthis is the last welcome message I'll send you. If you'd like to join us, applying remains free and we usually verify it within two working days.\n\nEvery week new women sign up looking for reliable professionals with clear prices: I'd be glad to recommend your name too.\n\nKind regards,\nOlga", "pulsante": "Apply for free"},
  "fr": {"oggetto": "{nome}, un dernier message de ma part", "testo": "Bonjour {nome},\n\nceci est le dernier message de bienvenue que je vous envoie. Si vous souhaitez nous rejoindre, la candidature reste gratuite et nous la vérifions généralement sous deux jours ouvrés.\n\nChaque semaine, de nouvelles femmes s'inscrivent en cherchant des professionnels sérieux aux tarifs clairs : je serais heureuse de leur indiquer aussi votre nom.\n\nBien cordialement,\nOlga", "pulsante": "Candidater gratuitement"},
  "ru": {"oggetto": "{nome}, последнее письмо от меня", "testo": "Здравствуйте, {nome}!\n\nЭто последнее приветственное письмо. Если захотите присоединиться, заявка остаётся бесплатной, и обычно мы проверяем её за два рабочих дня.\n\nКаждую неделю регистрируются новые женщины, которые ищут надёжных специалистов с понятными ценами: я буду рада рекомендовать и вас.\n\nС уважением,\nОльга", "pulsante": "Подать заявку бесплатно"}}$j$::jsonb),
 ('pro_invito_personale', true, 'serie_pro', 5, 'Invito personale', 'Quando lo staff invita un professionista che conosce (Marketing professionisti → Invita un professionista). Il messaggio scritto nell''invito prende il posto di {messaggio}', array['nome', 'messaggio', 'con']::text[], $j${
  "it": {"oggetto": "{nome}, un invito da {con}", "testo": "Ciao {nome},\n\n{messaggio}\n\n{con}", "pulsante": "Scopri Nocanty"},
  "en": {"oggetto": "{nome}, an invitation from {con}", "testo": "Hi {nome},\n\n{messaggio}\n\n{con}", "pulsante": "Discover Nocanty"},
  "fr": {"oggetto": "{nome}, une invitation de {con}", "testo": "Bonjour {nome},\n\n{messaggio}\n\n{con}", "pulsante": "Découvrir Nocanty"},
  "ru": {"oggetto": "{nome}, приглашение от {con}", "testo": "Здравствуйте, {nome}!\n\n{messaggio}\n\n{con}", "pulsante": "Узнать о Nocanty"}}$j$::jsonb),
 ('premio_collega', true, 'professionisti', 40, 'Un collega si è abbonato: mesi gratis', 'Quando un collega invitato con il link personale paga il primo abbonamento', array['nome', 'con', 'mesi']::text[], $j${
  "it": {"oggetto": "Grazie! Hai {mesi} mese/i di abbonamento in regalo", "testo": "Ciao {nome},\n\n{con} si è iscritto con il tuo link e ha attivato l'abbonamento. Come promesso, abbiamo aggiunto {mesi} mese/i gratis al tuo abbonamento.\n\nGrazie per aver fatto conoscere Nocanty ai tuoi colleghi.", "pulsante": "Vedi il tuo abbonamento"},
  "en": {"oggetto": "Thank you! You have {mesi} free month(s)", "testo": "Hi {nome},\n\n{con} signed up with your link and activated the subscription. As promised, we added {mesi} free month(s) to your subscription.\n\nThank you for introducing Nocanty to your colleagues.", "pulsante": "See your subscription"},
  "fr": {"oggetto": "Merci ! Vous avez {mesi} mois offert(s)", "testo": "Bonjour {nome},\n\n{con} s'est inscrit avec votre lien et a activé l'abonnement. Comme promis, nous avons ajouté {mesi} mois gratuit(s) à votre abonnement.\n\nMerci d'avoir fait connaître Nocanty à vos confrères.", "pulsante": "Voir mon abonnement"},
  "ru": {"oggetto": "Спасибо! Вам в подарок {mesi} мес. подписки", "testo": "Здравствуйте, {nome}!\n\n{con} зарегистрировался по вашей ссылке и оформил подписку. Как и обещали, мы добавили {mesi} мес. бесплатно к вашей подписке.\n\nСпасибо, что рассказали коллегам о Nocanty.", "pulsante": "Моя подписка"}}$j$::jsonb)
on conflict (evento) do update set gruppo = excluded.gruppo, ordine = excluded.ordine, titolo = excluded.titolo,
  quando = excluded.quando, variabili = excluded.variabili, testi_suggeriti = excluded.testi_suggeriti;

-- ── 6. Impostazioni: premio collega, newsletter professionisti, formati dei post ──
insert into public.impostazioni_sito (chiave, valore) values
 ('pro_invito_mesi_gratis', '1'),
 ('pro_newsletter_ogni_giorni', '14'),
 ('formati_post', $j${
  "facebook":  {"formato": "191x100", "stili": {"foto": 40, "olga": 25, "carosello": 10, "citazione": 25}, "max_caratteri": 600,  "hashtag_n": 3,  "hashtag_fissi": "#divorziofacile", "invito": "Iscriviti gratis: trovi guide e professionisti verificati.", "emoji": "poche", "pro": 0},
  "instagram": {"formato": "4x5",     "stili": {"foto": 30, "olga": 25, "carosello": 30, "citazione": 15}, "max_caratteri": 900,  "hashtag_n": 10, "hashtag_fissi": "#divorziofacile #separazione", "invito": "Link in bio per iscriverti gratis.", "emoji": "poche", "pro": 0},
  "tiktok":    {"formato": "9x16",    "stili": {"foto": 20, "olga": 30, "carosello": 50, "citazione": 0},  "max_caratteri": 300,  "hashtag_n": 5,  "hashtag_fissi": "#divorziofacile", "invito": "Link in bio.", "emoji": "poche", "pro": 0},
  "linkedin":  {"formato": "191x100", "stili": {"foto": 50, "olga": 30, "carosello": 10, "citazione": 10}, "max_caratteri": 1300, "hashtag_n": 3,  "hashtag_fissi": "#dirittodifamiglia", "invito": "Sei un professionista? Entra in Nocanty.", "emoji": "nessuna", "pro": 40}}$j$)
on conflict (chiave) do nothing;

-- I post ricordano il modello grafico e la ricerca della foto (per «Cambia foto»)
alter table public.post_social add column if not exists stile text;
alter table public.post_social add column if not exists tono text;
alter table public.post_social add column if not exists foto_cerca text;
alter table public.post_social add column if not exists pubblico text not null default 'clienti';
alter table public.articoli_blog add column if not exists tono text;
alter table public.articoli_blog add column if not exists foto_cerca text;

-- ── 7. L'IA vede anche le iscrizioni dei professionisti e i loro contatti ─────
create or replace function public.marketing_numeri_settimane(p_settimane int default 8) returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare v_da date := (date_trunc('week', now() at time zone 'Europe/Zurich') - make_interval(weeks => greatest(1, least(p_settimane, 26)) - 1))::date;
        r jsonb;
begin
  if not (public.df_is_admin() or coalesce(auth.role(), '') = 'service_role') then raise exception 'Solo per gli amministratori'; end if;
  with sett as (select generate_series(v_da, date_trunc('week', now() at time zone 'Europe/Zurich')::date, interval '1 week')::date as s)
  select jsonb_agg(jsonb_build_object(
    'settimana', s.s,
    'iscrizioni', (select count(*) from public.iscrizioni_origine i where i.tipo = 'cliente' and (i.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'iscrizioni_professionisti', (select count(*) from public.iscrizioni_origine i where i.tipo = 'professionista' and (i.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'contatti_professionisti', (select count(*) from public.contatti_pro c where (c.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'abbonamenti_nuovi', (select count(*) from public.abbonamenti_pagamenti a where (a.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6
                            and not exists (select 1 from public.abbonamenti_pagamenti b where b.professionista_id = a.professionista_id and b.created_at < a.created_at)),
    'contatti_guide', (select count(*) from public.contatti_email c where (c.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'contatti_con_newsletter', (select count(*) from public.contatti_email c where c.newsletter and (c.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'guide_richieste', (select coalesce(jsonb_object_agg(g.guida, g.n), '{}'::jsonb) from (select guida, count(*) n from public.richieste_guide r
                         where (r.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6 group by guida) g),
    'contatti_per_fonte', (select coalesce(jsonb_object_agg(f.fonte, f.n), '{}'::jsonb) from (select coalesce(fonte, 'diretto') fonte, count(*) n from public.contatti_email c
                         where (c.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6 group by 1) f),
    'richieste', (select count(*) from public.richieste_contatto c where (c.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'visite', (select coalesce(sum(v.visite), 0) from public.visite_pagine v where v.giorno between s.s and s.s + 6),
    'consulenze', (select count(*) from public.acquisti a join public.prodotti p on p.id = a.prodotto_id
                    where p.categoria in ('onboarding', 'percorso') and a.stato = 'pagato'
                      and (a.acquistato_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'usciti', (select count(*) from public.articoli_blog b where b.stato = 'pubblicato' and coalesce(b.lingua, 'it') = 'it'
                 and (b.pubblicato_il at time zone 'Europe/Zurich')::date between s.s and s.s + 6)
             + (select count(*) from public.post_social p where p.stato = 'pubblicato'
                 and (p.pubblicato_il at time zone 'Europe/Zurich')::date between s.s and s.s + 6)
             + (select count(*) from public.post_gruppi p where p.stato = 'pubblicato'
                 and (p.pubblicato_il at time zone 'Europe/Zurich')::date between s.s and s.s + 6)
  ) order by s.s desc) into r from sett s;
  return coalesce(r, '[]'::jsonb);
end $f$;
grant execute on function public.marketing_numeri_settimane(int) to authenticated, service_role;

-- ── 8. Account di prova: funzionano come gli altri ma si vedono solo tra loro ──
alter table public.profiles add column if not exists di_prova boolean not null default false;
alter table public.professionisti add column if not exists di_prova boolean not null default false;

create or replace view public.v_professionisti_pubblici as
select pr.id, pr.tipo, pr.titolo, pr.biografia, pr.specializzazioni, pr.foto_profilo_url,
       pr.citta, pr.provincia, pr.cause_trattate, pr.listino, pr.ordine_albo,
       pr.in_evidenza,
       p.nome, p.cognome,
       case when c.mostra then p.email end as email,
       case when c.mostra then p.telefono end as telefono
  from public.professionisti pr
  join public.profiles p on p.id = pr.profile_id
  cross join lateral (
    select coalesce((select valore from public.impostazioni_sito where chiave = 'mostra_contatti_professionisti'), 'no') = 'si'
        or exists (select 1 from public.richieste_contatto rc
                    where rc.professionista_id = pr.id and rc.cliente_id = auth.uid() and rc.stato = 'accettata') as mostra
  ) c
 where pr.stato_verifica = 'verificato'
   and pr.abbonamento_stato = 'attivo'
   and coalesce(pr.abbonamento_scadenza, now() + interval '1 day') > now()
   and pr.pubblicato
   and (not pr.di_prova or exists (select 1 from public.profiles io where io.id = auth.uid() and io.di_prova));

-- ── 9. «Crea i post di questa settimana» per un social appena collegato ───────
-- Il pulsante mette la richiesta in coda; il compito dell'IA controlla ogni ora (8-21) e scrive i post fino a domenica.
-- La domenica il pulsante non serve: ci pensa il giro del lunedì.
create table if not exists public.richieste_ia (
  id         uuid primary key default gen_random_uuid(),
  tipo       text not null default 'post_canale',
  canale     text,
  stato      text not null default 'in_coda' check (stato in ('in_coda', 'in_corso', 'fatta', 'errore')),
  esito      text,
  creata_da  uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  fatta_il   timestamptz
);
alter table public.richieste_ia enable row level security;
create policy richieste_ia_marketing on public.richieste_ia for select to authenticated using (public.df_ha_permesso('marketing'));

create or replace function public.richiedi_post_canale(p_canale text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.df_ha_permesso('marketing') then raise exception 'Non hai il permesso Marketing'; end if;
  if extract(isodow from now() at time zone 'Europe/Zurich') = 7 then raise exception 'Oggi è domenica: i post di questo social li prepara il giro di domani mattina'; end if;
  if not exists (select 1 from public.canali_social where canale = p_canale and collegato) then raise exception 'Prima collega il social'; end if;
  select id into v_id from public.richieste_ia where tipo = 'post_canale' and canale = p_canale and stato in ('in_coda', 'in_corso');
  if v_id is not null then return v_id; end if;
  insert into public.richieste_ia (tipo, canale, creata_da) values ('post_canale', p_canale, auth.uid()) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.richiedi_post_canale(text) from public, anon;
grant execute on function public.richiedi_post_canale(text) to authenticated;

-- Nocanty — marketing con due pubblici: clienti e professionisti (23 novembre 2026)
-- Ogni contenuto, gruppo e piano dell'IA ha il suo pubblico. Il calendario delle uscite è uno solo:
-- ogni orario è «HH:MM» (clienti) oppure «HH:MM|pro» (professionisti).
-- Regola: un post per le clienti e uno per i professionisti non escono mai a meno di 2 ore l'uno dall'altro.

alter table public.articoli_blog    add column if not exists pubblico text not null default 'clienti';
alter table public.gruppi_community add column if not exists pubblico text not null default 'clienti';
alter table public.marketing_piani  add column if not exists pubblico text not null default 'clienti';
alter table public.post_social      alter column pubblico set default 'clienti';
do $$ begin
  alter table public.articoli_blog    add constraint articoli_blog_pubblico_check    check (pubblico in ('clienti', 'professionisti'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.gruppi_community add constraint gruppi_community_pubblico_check check (pubblico in ('clienti', 'professionisti'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.marketing_piani  add constraint marketing_piani_pubblico_check  check (pubblico in ('clienti', 'professionisti'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.post_social      add constraint post_social_pubblico_check      check (pubblico in ('clienti', 'professionisti'));
exception when duplicate_object then null; end $$;

-- Impostazioni del marketing per i professionisti (interruttore, obiettivi, limiti; regole; formati)
insert into public.impostazioni_sito (chiave, valore) values
 ('marketing_ia_pro', '{"attivo": false, "obiettivi": {"candidature": "alta", "abbonamenti": "alta", "contatti": "media", "visite": "media"}, "limiti": {"articoli": 1, "newsletter": 1, "post_giorno": 1, "post_settimana": 2}, "note": ""}'),
 ('linee_editoriali_pro', 'Parliamo ai professionisti (avvocati di famiglia, mediatori familiari, psicologi, periti CTU, investigatori, traduttori giurati, coach) con tono professionale, concreto e rispettoso. Cosa offriamo: clienti già informate e orientate, prezzi chiari scelti da loro, profilo verificato, candidatura gratuita e poi abbonamento (49 € al mese o 490 € all''anno). Non promettiamo mai un numero di clienti o di incarichi. Niente toni da pubblicità aggressiva.'),
 ('formati_post_pro', $j${
  "facebook":  {"formato": "191x100", "stili": {"foto": 50, "olga": 30, "carosello": 10, "citazione": 10}, "max_caratteri": 700,  "hashtag_n": 3, "hashtag_fissi": "#avvocati #dirittodifamiglia", "invito": "Candidati gratis: www.nocanty.com/diventa-professionista", "emoji": "nessuna"},
  "instagram": {"formato": "4x5",     "stili": {"foto": 30, "olga": 30, "carosello": 30, "citazione": 10}, "max_caratteri": 900,  "hashtag_n": 8, "hashtag_fissi": "#avvocati #mediazionefamiliare", "invito": "Sei un professionista? Link in bio.", "emoji": "poche"},
  "tiktok":    {"formato": "9x16",    "stili": {"foto": 20, "olga": 40, "carosello": 40, "citazione": 0},  "max_caratteri": 300,  "hashtag_n": 4, "hashtag_fissi": "#avvocati", "invito": "Link in bio.", "emoji": "poche"},
  "linkedin":  {"formato": "191x100", "stili": {"foto": 40, "olga": 30, "carosello": 20, "citazione": 10}, "max_caratteri": 1300, "hashtag_n": 3, "hashtag_fissi": "#dirittodifamiglia #avvocati", "invito": "Candidati gratis su Nocanty.", "emoji": "nessuna"}}$j$)
on conflict (chiave) do nothing;

-- Approvato dopo l'orario → prossimo orario libero del calendario, per il pubblico giusto,
-- senza un altro post sullo stesso social e senza un post dell'altro pubblico a meno di 2 ore.
drop function if exists public.df_prossimo_orario(text, timestamptz);
create or replace function public.df_prossimo_orario(p_canale text, p_previsto timestamptz, p_pubblico text default 'clienti') returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare v_piano jsonb; v_oggi date := (now() at time zone 'Europe/Zurich')::date; d int; v_giorno date; h text; v_ts timestamptz; v_pro boolean := p_pubblico = 'professionisti';
begin
  begin select valore::jsonb into v_piano from public.impostazioni_sito where chiave = 'piano_settimana'; exception when others then v_piano := null; end;
  if v_piano ? p_canale then
    for d in 0..13 loop
      v_giorno := v_oggi + d;
      for h in select x from jsonb_array_elements_text(coalesce(v_piano -> p_canale -> extract(isodow from v_giorno)::int::text, '[]'::jsonb)) x order by 1 loop
        continue when (h like '%|pro') <> v_pro;
        v_ts := (v_giorno + split_part(h, '|', 1)::time) at time zone 'Europe/Zurich';
        continue when v_ts <= now() + interval '10 minutes';
        continue when exists (select 1 from public.post_social p where p.canale = p_canale and p.stato = 'programmato' and p.programmato_il = v_ts);
        continue when exists (select 1 from public.post_social p where p.stato = 'programmato' and coalesce(p.pubblico, 'clienti') <> p_pubblico
                                and p.programmato_il between v_ts - interval '2 hours' and v_ts + interval '2 hours');
        return v_ts;
      end loop;
    end loop;
  end if;
  v_ts := ((v_oggi + 1) + ((coalesce(p_previsto, now()) at time zone 'Europe/Zurich')::time)) at time zone 'Europe/Zurich';
  return v_ts;
end $$;

create or replace function public.df_orario_approvazione() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_canale text;
begin
  if old.stato is distinct from 'da_approvare' then return new; end if;
  if tg_table_name = 'articoli_blog' and new.stato = 'programmato' and new.programmato_il is not null and new.programmato_il <= now() then
    new.programmato_il := public.df_prossimo_orario('blog', old.programmato_il, coalesce(new.pubblico, 'clienti'));
  elsif tg_table_name = 'post_social' and new.stato = 'programmato' and new.programmato_il is not null and new.programmato_il <= now() then
    new.programmato_il := public.df_prossimo_orario(new.canale, old.programmato_il, coalesce(new.pubblico, 'clienti'));
  elsif tg_table_name = 'campagne_email' and new.stato = 'programmata' and new.programmata_il is not null and new.programmata_il <= now() then
    new.programmata_il := public.df_prossimo_orario('newsletter', old.programmata_il, case when new.destinatari = 'contatti_pro' then 'professionisti' else 'clienti' end);
  elsif tg_table_name = 'post_gruppi' and new.stato = 'da_pubblicare' and new.dal <= now() then
    select case when collegato then 'telegram' end into v_canale from public.gruppi_community where id = new.gruppo_id;
    if v_canale is not null then new.dal := public.df_prossimo_orario('telegram', old.dal); end if;  -- i gruppi a mano restano «pronti da pubblicare»
  end if;
  return new;
end $$;

