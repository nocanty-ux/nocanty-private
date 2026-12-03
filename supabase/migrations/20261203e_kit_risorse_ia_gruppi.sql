-- Risorse: audiolibri, testimonianze e lettere (gli articoli restano in articoli_blog, i libri in prodotti)
create table if not exists public.risorse (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('audiolibro', 'testimonianza', 'lettera')),
  lingua text not null default 'it' check (lingua in ('it', 'en', 'fr', 'ru', 'tutte')),
  titolo text not null,
  autore text,                 -- testimonianze: «Anna, 38 anni, Milano» o «Testimonianza anonima»; lettere: chi la firma
  testo text,                  -- testimonianze e lettere: il testo (una riga vuota = nuovo paragrafo); audiolibri: descrizione
  copertina_url text,
  link text,                   -- audiolibri: dove ascoltarlo (Audible, Spotify, YouTube…)
  durata text,                 -- audiolibri: es. «4 ore 20 min»
  consenso boolean not null default false,  -- testimonianze: la persona ha dato il consenso scritto alla pubblicazione
  pubblicato boolean not null default false,
  ordine int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint testimonianza_con_consenso check (tipo <> 'testimonianza' or not pubblicato or consenso)
);
alter table public.risorse enable row level security;
create policy risorse_pubbliche on public.risorse for select using (pubblicato or public.df_ha_permesso('marketing'));
create policy risorse_staff on public.risorse for all to authenticated
  using (public.df_ha_permesso('marketing')) with check (public.df_ha_permesso('marketing'));
grant select on public.risorse to anon, authenticated;

-- Copertine (pubbliche)
insert into storage.buckets (id, name, public) values ('risorse', 'risorse', true) on conflict (id) do nothing;
create policy risorse_file_leggi on storage.objects for select using (bucket_id = 'risorse');
create policy risorse_file_staff on storage.objects for all to authenticated
  using (bucket_id = 'risorse' and public.df_ha_permesso('marketing'))
  with check (bucket_id = 'risorse' and public.df_ha_permesso('marketing'));

-- Nocanty — Marketing automatico IA (22 novembre 2026)
-- Ogni lunedì l'IA legge i risultati, propone il piano della settimana (argomenti, canali, giorni, orari, perché)
-- e scrive i contenuti. Si accende e si spegne da Admin → Marketing → Marketing automatico IA.

-- 1. I piani proposti dall'IA, uno per settimana
create table if not exists public.marketing_piani (
  id           uuid primary key default gen_random_uuid(),
  settimana    date not null,                        -- lunedì della settimana
  stato        text not null default 'da_approvare' check (stato in ('da_approvare', 'approvato', 'scartato')),
  analisi      text,                                 -- cosa ha funzionato e cosa no nelle settimane prima
  strategia    text,                                 -- cosa prova questa settimana e perché
  obiettivi    jsonb,                                -- gli obiettivi in vigore quando ha scritto il piano
  voci         jsonb not null default '[]'::jsonb,   -- [{tipo, canale, lingua, quando, argomento, motivo}]
  created_at   timestamptz not null default now(),
  approvato_il timestamptz
);
create index if not exists marketing_piani_settimana_idx on public.marketing_piani (settimana desc);
alter table public.marketing_piani enable row level security;
create policy marketing_piani_admin on public.marketing_piani for all using (public.df_is_admin()) with check (public.df_is_admin());

-- 2. Ogni contenuto sa da quale piano nasce (per approvarli tutti insieme e misurarli)
alter table public.articoli_blog  add column if not exists piano_id uuid references public.marketing_piani(id) on delete set null;
alter table public.post_social    add column if not exists piano_id uuid references public.marketing_piani(id) on delete set null;
alter table public.campagne_email add column if not exists piano_id uuid references public.marketing_piani(id) on delete set null;

-- 3. Interruttore, obiettivi e limiti (spento finché non lo accendi tu)
insert into public.impostazioni_sito (chiave, valore)
values ('marketing_ia', '{"attivo":false,"obiettivi":{"iscrizioni":"alta","richieste":"alta","visite":"media","consulenze":"media"},"limiti":{"articoli":2,"newsletter":1,"post_giorno":1},"note":""}')
on conflict (chiave) do nothing;

-- 4. I numeri settimana per settimana (li leggono la pagina e l'IA)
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
    'richieste', (select count(*) from public.richieste_contatto c where (c.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'visite', (select coalesce(sum(v.visite), 0) from public.visite_pagine v where v.giorno between s.s and s.s + 6),
    'consulenze', (select count(*) from public.acquisti a join public.prodotti p on p.id = a.prodotto_id
                    where p.categoria in ('onboarding', 'percorso') and a.stato = 'pagato'
                      and (a.acquistato_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'usciti', (select count(*) from public.articoli_blog b where b.stato = 'pubblicato' and coalesce(b.lingua, 'it') = 'it'
                 and (b.pubblicato_il at time zone 'Europe/Zurich')::date between s.s and s.s + 6)
             + (select count(*) from public.post_social p where p.stato = 'pubblicato'
                 and (p.pubblicato_il at time zone 'Europe/Zurich')::date between s.s and s.s + 6)
  ) order by s.s desc) into r from sett s;
  return coalesce(r, '[]'::jsonb);
end $f$;
grant execute on function public.marketing_numeri_settimane(int) to authenticated, service_role;

-- 5. I numerini del menu admin: cose da fare o da vedere per ogni voce
create or replace function public.admin_contatori() returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare r jsonb := '{}'::jsonb; n int; oggi date := (now() at time zone 'Europe/Zurich')::date;
begin
  if not public.df_is_staff() then return r; end if;
  -- ogni conteggio è separato: se uno fallisce, gli altri restano
  begin select count(*) into n from public.appuntamenti where (data_ora_inizio at time zone 'Europe/Zurich')::date = oggi; r := r || jsonb_build_object('calendario', n); exception when others then null; end;
  begin select count(*) into n from public.tickets where stato = 'aperto'; r := r || jsonb_build_object('assistenza', n); exception when others then null; end;
  begin select count(*) into n from public.professionisti where stato_verifica = 'in_attesa'; r := r || jsonb_build_object('professionisti', n); exception when others then null; end;
  begin select count(*) into n from public.notifiche_utente where profile_id = auth.uid() and not letta and link like '/dashboard/admin/vendite%'; r := r || jsonb_build_object('vendite', n); exception when others then null; end;
  begin
    select (select count(distinct coalesce(gruppo_id, id)) from public.articoli_blog where stato = 'da_approvare')
         + (select count(*) from public.post_social where stato = 'da_approvare')
         + (select count(*) from public.campagne_email where stato = 'da_approvare') into n;
    r := r || jsonb_build_object('contenuti', n);
  exception when others then null; end;
  return r;
end $f$;
grant execute on function public.admin_contatori() to authenticated;

-- Nocanty — Gruppi e community (22 novembre 2026)
-- Gruppi Facebook, Telegram, WhatsApp, VK… dove Olga partecipa con il suo profilo: stato del contatto con
-- l'amministratore e i post che presentano gli articoli del blog nella lingua di ogni gruppo.
-- I social non permettono di pubblicare nei gruppi con un programma: l'IA scrive, Olga copia e pubblica.

create table if not exists public.gruppi_community (
  id            uuid primary key default gen_random_uuid(),
  piattaforma   text not null default 'facebook'
                check (piattaforma in ('facebook', 'telegram', 'whatsapp', 'vk', 'ok', 'reddit', 'linkedin', 'altro')),
  nome          text not null,
  link          text not null,
  lingua        text not null default 'it',     -- it, en, fr, ru, uk, ro, es, pt, sq, ar…
  luogo         text,                           -- città o Paese
  iscritti      int,
  privacy       text not null default 'privato' check (privacy in ('pubblico', 'privato')),
  regole        text,                           -- regole del gruppo da rispettare (giorni, link, temi)
  post_settimana int check (post_settimana between 1 and 21), -- vuoto = solo gli articoli nuovi; numero = anche consigli, domande, risposte
  stato         text not null default 'da_contattare'
                check (stato in ('nostro', 'da_contattare', 'messaggio_inviato', 'approvato', 'rifiutato')), -- nostro = gruppo creato da noi
  note          text,
  codice        text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), -- per i link tracciati
  created_at    timestamptz not null default now(),
  aggiornato_il timestamptz not null default now()
);
alter table public.gruppi_community enable row level security;
create policy gruppi_community_admin on public.gruppi_community for all using (public.df_is_admin()) with check (public.df_is_admin());

create table if not exists public.post_gruppi (
  id            uuid primary key default gen_random_uuid(),
  gruppo_id     uuid not null references public.gruppi_community(id) on delete cascade,
  articolo_id   uuid references public.articoli_blog(id) on delete set null,
  testo         text not null,
  link          text,                           -- articolo o pagina del sito con il link tracciato del gruppo
  dal           timestamptz not null,           -- da quando si può pubblicare (uscita dell'articolo o giorno previsto)
  stato         text not null default 'da_approvare'
                check (stato in ('da_approvare', 'da_pubblicare', 'pubblicato', 'scartato')),
  pubblicato_il timestamptz,
  fonte         text not null default 'claude',
  created_at    timestamptz not null default now()
);
create index if not exists post_gruppi_stato_idx on public.post_gruppi (stato, dal);
alter table public.post_gruppi enable row level security;
create policy post_gruppi_admin on public.post_gruppi for all using (public.df_is_admin()) with check (public.df_is_admin());

-- Numerini del menu: aggiungo i post dei gruppi da approvare (Contenuti) e da pubblicare oggi (Gruppi e community)
create or replace function public.admin_contatori() returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare r jsonb := '{}'::jsonb; n int; oggi date := (now() at time zone 'Europe/Zurich')::date;
begin
  if not public.df_is_staff() then return r; end if;
  begin select count(*) into n from public.appuntamenti where (data_ora_inizio at time zone 'Europe/Zurich')::date = oggi; r := r || jsonb_build_object('calendario', n); exception when others then null; end;
  begin select count(*) into n from public.tickets where stato = 'aperto'; r := r || jsonb_build_object('assistenza', n); exception when others then null; end;
  begin select count(*) into n from public.professionisti where stato_verifica = 'in_attesa'; r := r || jsonb_build_object('professionisti', n); exception when others then null; end;
  begin select count(*) into n from public.notifiche_utente where profile_id = auth.uid() and not letta and link like '/dashboard/admin/vendite%'; r := r || jsonb_build_object('vendite', n); exception when others then null; end;
  begin
    select (select count(distinct coalesce(gruppo_id, id)) from public.articoli_blog where stato = 'da_approvare')
         + (select count(*) from public.post_social where stato = 'da_approvare')
         + (select count(*) from public.campagne_email where stato = 'da_approvare')
         + (select count(*) from public.post_gruppi where stato = 'da_approvare') into n;
    r := r || jsonb_build_object('contenuti', n);
  exception when others then null; end;
  begin select count(*) into n from public.post_gruppi where stato = 'da_pubblicare' and dal <= now(); r := r || jsonb_build_object('gruppi', n); exception when others then null; end;
  return r;
end $f$;
grant execute on function public.admin_contatori() to authenticated;

-- Nocanty — materiali gratuiti (22 novembre 2026)
-- Chi chiede una guida dal sito lascia nome ed email: entra nei contatti, riceve la guida via email
-- e, solo se ha spuntato la casella, anche la newsletter. Dopo 3 giorni riceve un invito a iscriversi.
-- Le email partono dalla funzione invia-email (subito e, in ogni caso, dal giro automatico ogni 10 minuti).

create table if not exists public.contatti_email (
  id                    uuid primary key default gen_random_uuid(),
  email                 text not null unique,
  nome                  text,
  lingua                text not null default 'it',
  newsletter            boolean not null default false,
  newsletter_consenso_il timestamptz,
  newsletter_token      text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  fonte                 text,
  pagina                text,
  campagna              text,
  invito_inviato_il     timestamptz,
  created_at            timestamptz not null default now()
);
alter table public.contatti_email enable row level security;
create policy contatti_email_marketing on public.contatti_email for select to authenticated using (public.df_ha_permesso('marketing'));

create table if not exists public.richieste_guide (
  id          bigint generated always as identity primary key,
  contatto_id uuid not null references public.contatti_email(id) on delete cascade,
  guida       text not null,
  email_inviata boolean not null default false,
  inviata_il  timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists richieste_guide_da_inviare on public.richieste_guide (created_at) where not email_inviata;
alter table public.richieste_guide enable row level security;
create policy richieste_guide_marketing on public.richieste_guide for select to authenticated using (public.df_ha_permesso('marketing'));

-- Dal sito, anche senza account. Massimo 10 richieste al giorno per indirizzo.
create or replace function public.richiedi_guida(p_email text, p_nome text, p_guida text, p_lingua text, p_newsletter boolean, p_origine jsonb default '{}')
returns boolean language plpgsql security definer set search_path = public as $$
declare v_email text := lower(trim(p_email)); v_id uuid;
begin
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or length(v_email) > 160 then raise exception 'email non valida'; end if;
  if p_guida !~ '^[a-z0-9-]{3,80}$' then raise exception 'guida sconosciuta'; end if;
  insert into public.contatti_email (email, nome, lingua, newsletter, newsletter_consenso_il, fonte, pagina, campagna)
  values (v_email, nullif(left(trim(coalesce(p_nome, '')), 60), ''),
          case when p_lingua in ('it', 'en') then p_lingua else 'it' end,
          coalesce(p_newsletter, false), case when p_newsletter then now() end,
          lower(left(coalesce(p_origine ->> 'fonte', 'diretto'), 30)), left(p_origine ->> 'pagina', 200), left(p_origine ->> 'campagna', 100))
  on conflict (email) do update set
    nome = coalesce(excluded.nome, contatti_email.nome),
    lingua = excluded.lingua,
    newsletter = contatti_email.newsletter or excluded.newsletter,
    newsletter_consenso_il = case when excluded.newsletter and not contatti_email.newsletter then now() else contatti_email.newsletter_consenso_il end
  returning id into v_id;
  if (select count(*) from public.richieste_guide where contatto_id = v_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'troppe richieste';
  end if;
  insert into public.richieste_guide (contatto_id, guida) values (v_id, p_guida);
  return true;
end $$;
revoke all on function public.richiedi_guida(text, text, text, text, boolean, jsonb) from public;
grant execute on function public.richiedi_guida(text, text, text, text, boolean, jsonb) to anon, authenticated;

-- Il link «Non voglio più riceverla» vale anche per i contatti senza account
create or replace function public.newsletter_disiscrivi(p_token text) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int; m int;
begin
  if length(coalesce(p_token, '')) <> 64 then return false; end if;
  update public.profiles set newsletter = false, newsletter_consenso_il = null where newsletter_token = p_token;
  get diagnostics n = row_count;
  update public.contatti_email set newsletter = false, newsletter_consenso_il = null where newsletter_token = p_token;
  get diagnostics m = row_count;
  return n + m > 0;
end $$;
grant execute on function public.newsletter_disiscrivi(text) to anon, authenticated;

-- Le due email nuove, modificabili da Marketing → Email automatiche
insert into public.email_automatiche (evento, attiva, gruppo, ordine, titolo, quando, variabili, testi_suggeriti) values
 ('guida_richiesta', true, 'contatti', 30, 'Guida gratuita richiesta', 'Quando qualcuno chiede una guida gratuita dal sito (contiene il link per scaricarla)', array['nome', 'guida']::text[],
  '{"it": {"oggetto": "Ecco la tua guida: {guida}", "testo": "Ciao {nome},\n\ncome promesso, ecco «{guida}». La puoi scaricare, stampare e compilare con calma.\n\nSe ti serve altro, nella tua area riservata gratuita trovi tutte le 7 guide e 10 strumenti pratici da usare ogni giorno.\n\nUn abbraccio,\nOlga", "pulsante": "Scarica la guida"},
    "en": {"oggetto": "Here is your guide: {guida}", "testo": "Hi {nome},\n\nas promised, here is «{guida}». You can download it, print it and fill it in at your own pace.\n\nIf you need more, your free private area has all 7 guides and 10 practical tools for every day.\n\nWarmly,\nOlga", "pulsante": "Download the guide"},
    "fr": {"oggetto": "Voici ton guide : {guida}", "testo": "Bonjour {nome},\n\ncomme promis, voici « {guida} ». Tu peux le télécharger, l''imprimer et le remplir tranquillement.\n\nSi tu as besoin de plus, ton espace personnel gratuit contient les 7 guides et 10 outils pratiques pour chaque jour.\n\nJe t''embrasse,\nOlga", "pulsante": "Télécharger le guide"},
    "ru": {"oggetto": "Твоё руководство: {guida}", "testo": "Привет, {nome}!\n\nКак и обещала, вот «{guida}». Его можно скачать, распечатать и спокойно заполнить.\n\nЕсли нужно больше, в бесплатном личном кабинете есть все 7 руководств и 10 практических инструментов на каждый день.\n\nОбнимаю,\nОльга", "pulsante": "Скачать руководство"}}'::jsonb),
 ('guida_invito_iscrizione', true, 'contatti', 31, 'Invito a iscriversi (dopo una guida)', '3 giorni dopo la prima guida, se non si è ancora iscritta', array['nome']::text[],
  '{"it": {"oggetto": "{nome}, ti sono servite le guide?", "testo": "Ciao {nome},\n\nqualche giorno fa hai scaricato una delle mie guide. Spero ti sia stata utile.\n\nSe ti iscrivi gratis a Nocanty, nella tua area riservata trovi tutte le 7 guide, 10 strumenti pratici da usare giorno per giorno, uno spazio sicuro per i tuoi documenti e professionisti verificati, quando ne avrai bisogno.\n\nNon ti costa nulla e non ti impegna a nulla.\n\nOlga", "pulsante": "Iscriviti gratis"},
    "en": {"oggetto": "{nome}, were the guides helpful?", "testo": "Hi {nome},\n\na few days ago you downloaded one of my guides. I hope it helped.\n\nIf you sign up for free to Nocanty, your private area has all 7 guides, 10 practical day-by-day tools, a safe place for your documents and verified professionals for when you need them.\n\nIt costs nothing and commits you to nothing.\n\nOlga", "pulsante": "Sign up for free"},
    "fr": {"oggetto": "{nome}, les guides t''ont-ils aidée ?", "testo": "Bonjour {nome},\n\nil y a quelques jours, tu as téléchargé un de mes guides. J''espère qu''il t''a été utile.\n\nSi tu t''inscris gratuitement sur Nocanty, ton espace personnel contient les 7 guides, 10 outils pratiques au jour le jour, un endroit sûr pour tes documents et des professionnels vérifiés quand tu en auras besoin.\n\nCela ne coûte rien et n''engage à rien.\n\nOlga", "pulsante": "Je m''inscris gratuitement"},
    "ru": {"oggetto": "{nome}, руководства пригодились?", "testo": "Привет, {nome}!\n\nНесколько дней назад ты скачала одно из моих руководств. Надеюсь, оно помогло.\n\nЕсли зарегистрироваться бесплатно в Nocanty, в личном кабинете будут все 7 руководств, 10 практических инструментов на каждый день, безопасное место для документов и проверенные специалисты, когда понадобятся.\n\nЭто бесплатно и ни к чему не обязывает.\n\nОльга", "pulsante": "Зарегистрироваться бесплатно"}}'::jsonb)
on conflict (evento) do update set gruppo = excluded.gruppo, ordine = excluded.ordine, titolo = excluded.titolo,
  quando = excluded.quando, variabili = excluded.variabili, testi_suggeriti = excluded.testi_suggeriti;

-- ── Nuovo articolo nel blog → email a chi riceve la newsletter ─────────
-- Parte dal giro automatico (ogni 10 minuti) per gli articoli usciti nelle ultime 48 ore, una volta sola per articolo.
-- Ogni iscritta lo riceve nella sua lingua (se l'articolo esiste in quella lingua, altrimenti in italiano).
alter table public.articoli_blog add column if not exists email_inviata_il timestamptz;
update public.articoli_blog set email_inviata_il = now() where stato = 'pubblicato' and email_inviata_il is null;  -- gli articoli già usciti non partono

insert into public.email_automatiche (evento, attiva, gruppo, ordine, titolo, quando, variabili, testi_suggeriti) values
 ('nuovo_articolo', true, 'newsletter', 40, 'Nuovo articolo nel blog', 'Quando esce un nuovo articolo: a tutte le iscritte alla newsletter, nella loro lingua', array['nome', 'titolo', 'estratto']::text[],
  '{"it": {"oggetto": "Nuovo sul blog: {titolo}", "testo": "Ciao {nome},\n\nè appena uscito un nuovo articolo su Nocanty:\n\n«{titolo}»\n\n{estratto}\n\nSpero ti sia utile.\nOlga", "pulsante": "Leggi l''articolo"},
    "en": {"oggetto": "New on the blog: {titolo}", "testo": "Hi {nome},\n\na new article has just come out on Nocanty:\n\n«{titolo}»\n\n{estratto}\n\nI hope it helps.\nOlga", "pulsante": "Read the article"},
    "fr": {"oggetto": "Nouveau sur le blog : {titolo}", "testo": "Bonjour {nome},\n\nun nouvel article vient de paraître sur Nocanty :\n\n« {titolo} »\n\n{estratto}\n\nJ''espère qu''il te sera utile.\nOlga", "pulsante": "Lire l''article"},
    "ru": {"oggetto": "Новое в блоге: {titolo}", "testo": "Привет, {nome}!\n\nВ Nocanty только что вышла новая статья:\n\n«{titolo}»\n\n{estratto}\n\nНадеюсь, она будет полезна.\nОльга", "pulsante": "Читать статью"}}'::jsonb)
on conflict (evento) do update set gruppo = excluded.gruppo, ordine = excluded.ordine, titolo = excluded.titolo,
  quando = excluded.quando, variabili = excluded.variabili, testi_suggeriti = excluded.testi_suggeriti;

-- Nocanty — serie di 8 newsletter per chi ha lasciato l'email per una guida (22 novembre 2026)
-- Partono da sole, una a settimana (dal giorno 7 al giorno 56), solo a chi ha accettato la newsletter
-- e non si è ancora iscritta. Ognuna porta all'iscrizione gratuita. Si accendono, spengono e modificano
-- da Marketing → Email automatiche, gruppo «Serie per chi ha lasciato l'email».
alter table public.contatti_email add column if not exists serie_passo int not null default 0;

insert into public.email_automatiche (evento, attiva, gruppo, ordine, titolo, quando, variabili, testi_suggeriti) values
 ('serie_1', true, 'serie', 51, '1. Le 3 cose che vorrei aver saputo il primo giorno', '7 giorni dopo la prima guida, se non si è ancora iscritta e ha accettato la newsletter', array['nome']::text[], '{"it": {"oggetto": "{nome}, tre cose che vorrei aver saputo subito", "testo": "Ciao {nome},\n\nquando ho iniziato la mia separazione in Italia mi sentivo persa. Oggi, guardando indietro, ci sono tre cose che vorrei aver saputo il primo giorno.\n\nUno: non devi decidere tutto subito. Le scelte fatte di corsa sono quelle che pesano di più.\n\nDue: informarti non ti impegna a nulla. Capire come funziona ti dà calma, non ti obbliga a fare un passo.\n\nTre: non devi farlo da sola. Ci sono persone e professionisti che possono accompagnarti.\n\nPer questo ho creato Nocanty. Iscriverti è gratis e ti dà un''area tutta tua, con guide, strumenti pratici e un posto sicuro per i documenti.\n\nOlga", "pulsante": "Iscriviti gratis"}, "en": {"oggetto": "{nome}, three things I wish I had known straight away", "testo": "Hi {nome},\n\nwhen I started my separation in Italy I felt lost. Looking back today, there are three things I wish I had known on the first day.\n\nOne: you don''t have to decide everything now. Choices made in a hurry are the ones that weigh the most.\n\nTwo: getting informed commits you to nothing. Understanding how it works gives you calm; it doesn''t force you to take a step.\n\nThree: you don''t have to do it alone. There are people and professionals who can walk beside you.\n\nThat''s why I created Nocanty. Signing up is free and gives you a space of your own, with guides, practical tools and a safe place for your documents.\n\nOlga", "pulsante": "Sign up for free"}, "fr": {"oggetto": "{nome}, trois choses que j''aurais voulu savoir tout de suite", "testo": "Bonjour {nome},\n\nquand j''ai commencé ma séparation en Italie, je me sentais perdue. Aujourd''hui, avec le recul, il y a trois choses que j''aurais voulu savoir dès le premier jour.\n\nUn : tu n''as pas à tout décider maintenant. Les choix faits dans la précipitation sont ceux qui pèsent le plus.\n\nDeux : t''informer ne t''engage à rien. Comprendre comment ça marche apporte du calme, sans t''obliger à faire un pas.\n\nTrois : tu n''as pas à le faire seule. Des personnes et des professionnels peuvent t''accompagner.\n\nC''est pour cela que j''ai créé Nocanty. L''inscription est gratuite et te donne un espace à toi, avec des guides, des outils pratiques et un endroit sûr pour tes documents.\n\nOlga", "pulsante": "Je m''inscris gratuitement"}, "ru": {"oggetto": "{nome}, три вещи, которые я хотела бы знать сразу", "testo": "Привет, {nome}!\n\nКогда я начинала расставание в Италии, я чувствовала себя потерянной. Сегодня, оглядываясь назад, я вижу три вещи, которые хотела бы знать с первого дня.\n\nПервое: не нужно решать всё сразу. Решения, принятые в спешке, потом тяготят больше всего.\n\nВторое: узнавать — ни к чему не обязывает. Понимание того, как всё устроено, даёт спокойствие, а не заставляет делать шаг.\n\nТретье: не нужно проходить это одной. Есть люди и специалисты, которые могут быть рядом.\n\nПоэтому я создала Nocanty. Регистрация бесплатная и даёт тебе личное пространство с руководствами, практическими инструментами и надёжным местом для документов.\n\nОльга", "pulsante": "Зарегистрироваться бесплатно"}}'::jsonb),
 ('serie_2', true, 'serie', 52, '2. Come scegliere un professionista senza sbagliare', '14 giorni dopo la prima guida, se non si è ancora iscritta e ha accettato la newsletter', array['nome']::text[], '{"it": {"oggetto": "Come si sceglie l''avvocato giusto?", "testo": "Ciao {nome},\n\nuna delle domande che mi fate più spesso è: come faccio a trovare un avvocato di cui fidarmi?\n\nIl mio consiglio: non scegliere il primo nome che trovi. Chiedi sempre un preventivo scritto, verifica l''iscrizione all''albo e fai le domande giuste al primo incontro. Se non sei italiana, chiedi se ha già seguito casi come il tuo.\n\nSu Nocanty trovi avvocati, mediatori, psicologi e traduttori verificati uno per uno, con i prezzi chiari prima di contattarli. Li vedi solo dopo esserti iscritta, gratis.\n\nOlga", "pulsante": "Iscriviti gratis"}, "en": {"oggetto": "How do you choose the right lawyer?", "testo": "Hi {nome},\n\none of the questions I''m asked most often is: how do I find a lawyer I can trust?\n\nMy advice: don''t choose the first name you find. Always ask for a written quote, check their registration with the bar and ask the right questions at the first meeting. If you''re not Italian, ask whether they have handled cases like yours.\n\nOn Nocanty you''ll find lawyers, mediators, psychologists and translators verified one by one, with clear prices before you contact them. You can see them once you''ve signed up, for free.\n\nOlga", "pulsante": "Sign up for free"}, "fr": {"oggetto": "Comment choisir le bon avocat ?", "testo": "Bonjour {nome},\n\nune des questions qu''on me pose le plus souvent : comment trouver un avocat de confiance ?\n\nMon conseil : ne choisis pas le premier nom trouvé. Demande toujours un devis écrit, vérifie l''inscription au barreau et pose les bonnes questions au premier rendez-vous. Si tu n''es pas italienne, demande s''il a déjà suivi des cas comme le tien.\n\nSur Nocanty, tu trouves des avocats, médiateurs, psychologues et traducteurs vérifiés un par un, avec des prix clairs avant de les contacter. Tu les vois une fois inscrite, gratuitement.\n\nOlga", "pulsante": "Je m''inscris gratuitement"}, "ru": {"oggetto": "Как выбрать подходящего адвоката?", "testo": "Привет, {nome}!\n\nОдин из самых частых вопросов, которые мне задают: как найти адвоката, которому можно доверять?\n\nМой совет: не выбирай первое попавшееся имя. Всегда проси письменную смету, проверяй членство в коллегии адвокатов и задавай правильные вопросы на первой встрече. Если ты не гражданка Италии, спроси, вёл ли он дела, похожие на твоё.\n\nВ Nocanty есть адвокаты, медиаторы, психологи и переводчики, проверенные по одному, с понятными ценами ещё до обращения. Их видно после бесплатной регистрации.\n\nОльга", "pulsante": "Зарегистрироваться бесплатно"}}'::jsonb),
 ('serie_3', true, 'serie', 53, '3. I tuoi documenti al sicuro', '21 giorni dopo la prima guida, se non si è ancora iscritta e ha accettato la newsletter', array['nome']::text[], '{"it": {"oggetto": "Dove tieni i tuoi documenti?", "testo": "Ciao {nome},\n\nnei momenti difficili i documenti si perdono, finiscono in cassetti diversi o restano su un telefono che non è al sicuro.\n\nUn piccolo gesto che protegge: fai una copia di tutto e conservala dove solo tu puoi accedere.\n\nNella tua area di Nocanty c''è uno spazio privato per caricarli, gratis. Li ritrovi in un minuto e, quando vuoi, li condividi con il professionista che hai scelto, senza portarli ogni volta.\n\nOlga", "pulsante": "Iscriviti gratis"}, "en": {"oggetto": "Where do you keep your documents?", "testo": "Hi {nome},\n\nin difficult times documents get lost, end up in different drawers or stay on a phone that isn''t safe.\n\nA small step that protects you: make a copy of everything and keep it where only you can access it.\n\nIn your Nocanty area there is a private space to upload them, free of charge. You find them in a minute and, whenever you want, share them with the professional you''ve chosen, without carrying them around.\n\nOlga", "pulsante": "Sign up for free"}, "fr": {"oggetto": "Où gardes-tu tes documents ?", "testo": "Bonjour {nome},\n\ndans les moments difficiles, les documents se perdent, finissent dans des tiroirs différents ou restent sur un téléphone qui n''est pas sûr.\n\nUn petit geste qui protège : fais une copie de tout et garde-la là où toi seule peux y accéder.\n\nDans ton espace Nocanty, il y a un espace privé pour les charger, gratuitement. Tu les retrouves en une minute et, quand tu veux, tu les partages avec le professionnel choisi, sans les transporter à chaque fois.\n\nOlga", "pulsante": "Je m''inscris gratuitement"}, "ru": {"oggetto": "Где ты хранишь свои документы?", "testo": "Привет, {nome}!\n\nВ трудные времена документы теряются, оказываются в разных ящиках или остаются в телефоне, который не защищён.\n\nМаленький шаг, который защищает: сделай копию всего и храни её там, где доступ есть только у тебя.\n\nВ твоём кабинете Nocanty есть личное пространство, куда их можно бесплатно загрузить. Находишь их за минуту и, когда захочешь, делишься с выбранным специалистом, не нося их с собой.\n\nОльга", "pulsante": "Зарегистрироваться бесплатно"}}'::jsonb),
 ('serie_4', true, 'serie', 54, '4. I figli e le parole giuste', '28 giorni dopo la prima guida, se non si è ancora iscritta e ha accettato la newsletter', array['nome']::text[], '{"it": {"oggetto": "Come parlarne con i bambini", "testo": "Ciao {nome},\n\nse hai figli, probabilmente una delle tue paure più grandi è come stanno vivendo tutto questo.\n\nLe cose che aiutano di più sono semplici: dire la verità con parole adatte all''età, ripetere che non è colpa loro, spiegare cosa cambia e cosa resta uguale, e non parlare male dell''altro genitore davanti a loro.\n\nNella tua area gratuita trovi la guida completa, età per età, e gli strumenti per organizzare le settimane. E se ti serve, psicologi e mediatori verificati.\n\nOlga", "pulsante": "Iscriviti gratis"}, "en": {"oggetto": "How to talk about it with the children", "testo": "Hi {nome},\n\nif you have children, one of your biggest fears is probably how they''re living through all this.\n\nThe things that help most are simple: telling the truth with age-appropriate words, repeating that it''s not their fault, explaining what changes and what stays the same, and not speaking badly of the other parent in front of them.\n\nIn your free area you''ll find the complete guide, age by age, and tools to organise the weeks. And if you need them, verified psychologists and mediators.\n\nOlga", "pulsante": "Sign up for free"}, "fr": {"oggetto": "Comment en parler aux enfants", "testo": "Bonjour {nome},\n\nsi tu as des enfants, l''une de tes plus grandes peurs est sans doute la façon dont ils vivent tout cela.\n\nCe qui aide le plus est simple : dire la vérité avec des mots adaptés à leur âge, répéter que ce n''est pas leur faute, expliquer ce qui change et ce qui reste pareil, et ne pas dire de mal de l''autre parent devant eux.\n\nDans ton espace gratuit, tu trouves le guide complet, âge par âge, et des outils pour organiser les semaines. Et si besoin, des psychologues et médiateurs vérifiés.\n\nOlga", "pulsante": "Je m''inscris gratuitement"}, "ru": {"oggetto": "Как говорить об этом с детьми", "testo": "Привет, {nome}!\n\nЕсли у тебя есть дети, наверное, один из самых сильных страхов — как они это переживают.\n\nБольше всего помогают простые вещи: говорить правду словами по возрасту, повторять, что они не виноваты, объяснять, что меняется, а что остаётся прежним, и не говорить плохо о другом родителе при них.\n\nВ бесплатном кабинете есть полное руководство по возрастам и инструменты, чтобы организовать недели. А если нужно — проверенные психологи и медиаторы.\n\nОльга", "pulsante": "Зарегистрироваться бесплатно"}}'::jsonb),
 ('serie_5', true, 'serie', 55, '5. Conoscere i propri numeri', '35 giorni dopo la prima guida, se non si è ancora iscritta e ha accettato la newsletter', array['nome']::text[], '{"it": {"oggetto": "Sai quanto ti serve per vivere?", "testo": "Ciao {nome},\n\nquando si parla di soldi dopo una separazione, chi conosce i propri numeri è più forte. Eppure molte donne non sanno quanto spendono davvero in un mese.\n\nProva per una settimana a scrivere ogni sera le spese della giornata, anche le più piccole. Alla fine avrai un quadro chiaro, utile anche quando ne parlerai con l''avvocato.\n\nNella tua area gratuita trovi il diario delle spese giorno per giorno e il foglio del budget dopo la separazione, pronti da stampare.\n\nOlga", "pulsante": "Iscriviti gratis"}, "en": {"oggetto": "Do you know how much you need to live?", "testo": "Hi {nome},\n\nwhen money is discussed after a separation, the person who knows her own numbers is stronger. Yet many women don''t know how much they really spend in a month.\n\nFor one week, try writing down the day''s expenses every evening, even the smallest. At the end you''ll have a clear picture, useful also when you talk to your lawyer.\n\nIn your free area you''ll find the day-by-day expense diary and the post-separation budget sheet, ready to print.\n\nOlga", "pulsante": "Sign up for free"}, "fr": {"oggetto": "Sais-tu de combien tu as besoin pour vivre ?", "testo": "Bonjour {nome},\n\nquand on parle d''argent après une séparation, celle qui connaît ses chiffres est plus forte. Pourtant beaucoup de femmes ne savent pas combien elles dépensent vraiment en un mois.\n\nEssaie pendant une semaine de noter chaque soir les dépenses de la journée, même les plus petites. À la fin, tu auras une image claire, utile aussi quand tu en parleras avec l''avocat.\n\nDans ton espace gratuit, tu trouves le journal des dépenses jour après jour et la fiche budget après la séparation, prêts à imprimer.\n\nOlga", "pulsante": "Je m''inscris gratuitement"}, "ru": {"oggetto": "Ты знаешь, сколько тебе нужно на жизнь?", "testo": "Привет, {nome}!\n\nКогда после расставания речь заходит о деньгах, сильнее та, кто знает свои цифры. Но многие женщины не знают, сколько на самом деле тратят за месяц.\n\nПопробуй неделю каждый вечер записывать расходы за день, даже самые мелкие. В конце у тебя будет ясная картина — она пригодится и в разговоре с адвокатом.\n\nВ бесплатном кабинете есть ежедневный дневник расходов и бланк бюджета после расставания, готовые к печати.\n\nОльга", "pulsante": "Зарегистрироваться бесплатно"}}'::jsonb),
 ('serie_6', true, 'serie', 56, '6. La mia storia', '42 giorni dopo la prima guida, se non si è ancora iscritta e ha accettato la newsletter', array['nome']::text[], '{"it": {"oggetto": "Perché ho creato Nocanty", "testo": "Ciao {nome},\n\nti racconto una cosa di me. Sono arrivata in Italia da straniera, ho vissuto qui un lungo matrimonio e poi il divorzio. Ricordo bene la fatica di capire leggi, documenti e tempi in una lingua che non era la mia.\n\nNocanty è nato da lì: dal desiderio che nessuna donna debba sentirsi sola e confusa come mi sono sentita io.\n\nSe ti va, entra nella comunità: l''iscrizione è gratuita e ti dà accesso a tutto quello che avrei voluto avere allora.\n\nOlga", "pulsante": "Iscriviti gratis"}, "en": {"oggetto": "Why I created Nocanty", "testo": "Hi {nome},\n\nlet me tell you something about myself. I came to Italy as a foreigner, lived a long marriage here and then the divorce. I remember well how hard it was to understand laws, documents and timelines in a language that wasn''t mine.\n\nNocanty was born from that: from the wish that no woman should feel as alone and confused as I did.\n\nIf you like, join the community: signing up is free and gives you access to everything I wish I had back then.\n\nOlga", "pulsante": "Sign up for free"}, "fr": {"oggetto": "Pourquoi j''ai créé Nocanty", "testo": "Bonjour {nome},\n\nje te raconte quelque chose de moi. Je suis arrivée en Italie en tant qu''étrangère, j''y ai vécu un long mariage puis le divorce. Je me souviens bien de la difficulté à comprendre les lois, les documents et les délais dans une langue qui n''était pas la mienne.\n\nNocanty est né de là : du souhait qu''aucune femme ne se sente aussi seule et perdue que moi.\n\nSi tu veux, rejoins la communauté : l''inscription est gratuite et te donne accès à tout ce que j''aurais voulu avoir à l''époque.\n\nOlga", "pulsante": "Je m''inscris gratuitement"}, "ru": {"oggetto": "Почему я создала Nocanty", "testo": "Привет, {nome}!\n\nРасскажу немного о себе. Я приехала в Италию иностранкой, прожила здесь долгий брак, а потом прошла через развод. Я хорошо помню, как трудно было разбираться в законах, документах и сроках на чужом языке.\n\nNocanty родился из этого: из желания, чтобы ни одна женщина не чувствовала себя такой одинокой и растерянной, как я.\n\nЕсли хочешь, присоединяйся: регистрация бесплатная и открывает доступ ко всему, что я хотела бы иметь тогда.\n\nОльга", "pulsante": "Зарегистрироваться бесплатно"}}'::jsonb),
 ('serie_7', true, 'serie', 57, '7. Una consulenza con Olga', '49 giorni dopo la prima guida, se non si è ancora iscritta e ha accettato la newsletter', array['nome']::text[], '{"it": {"oggetto": "Vuoi parlarne con me?", "testo": "Ciao {nome},\n\na volte leggere non basta: serve parlare con qualcuno che ci è passato e che conosce il percorso.\n\nNella consulenza ti ascolto, mettiamo in ordine la tua situazione e capiamo insieme quali sono i prossimi passi e quali professionisti possono aiutarti. Non sostituisce l''avvocato, ma ti aiuta ad arrivarci con le idee chiare.\n\nPer prenotarla ti basta iscriverti gratis: dalla tua area scegli il giorno e l''ora.\n\nOlga", "pulsante": "Iscriviti gratis"}, "en": {"oggetto": "Would you like to talk to me?", "testo": "Hi {nome},\n\nsometimes reading isn''t enough: you need to talk to someone who has been through it and knows the path.\n\nIn a consultation I listen to you, we put your situation in order and work out together the next steps and which professionals can help. It doesn''t replace a lawyer, but it helps you get there with a clear head.\n\nTo book it, just sign up for free: from your area you choose the day and time.\n\nOlga", "pulsante": "Sign up for free"}, "fr": {"oggetto": "Tu veux en parler avec moi ?", "testo": "Bonjour {nome},\n\nparfois lire ne suffit pas : il faut parler avec quelqu''un qui est passé par là et qui connaît le chemin.\n\nPendant la consultation, je t''écoute, nous mettons ta situation en ordre et nous voyons ensemble les prochaines étapes et les professionnels qui peuvent t''aider. Cela ne remplace pas l''avocat, mais t''aide à y arriver les idées claires.\n\nPour la réserver, il suffit de t''inscrire gratuitement : depuis ton espace, tu choisis le jour et l''heure.\n\nOlga", "pulsante": "Je m''inscris gratuitement"}, "ru": {"oggetto": "Хочешь поговорить со мной?", "testo": "Привет, {nome}!\n\nИногда читать недостаточно: нужно поговорить с тем, кто через это прошёл и знает путь.\n\nНа консультации я тебя выслушаю, мы приведём в порядок твою ситуацию и вместе поймём следующие шаги и какие специалисты могут помочь. Это не заменяет адвоката, но помогает прийти к нему с ясной головой.\n\nЧтобы записаться, достаточно бесплатно зарегистрироваться: в кабинете выберешь день и время.\n\nОльга", "pulsante": "Зарегистрироваться бесплатно"}}'::jsonb),
 ('serie_8', true, 'serie', 58, '8. Il tuo prossimo capitolo', '56 giorni dopo la prima guida, se non si è ancora iscritta e ha accettato la newsletter', array['nome']::text[], '{"it": {"oggetto": "Il tuo prossimo capitolo", "testo": "Ciao {nome},\n\nin queste settimane ti ho scritto di documenti, figli, soldi e professionisti. Oggi voglio parlarti di te.\n\nUna separazione non è solo una fine: è anche l''inizio di un capitolo che puoi scrivere tu, un passo alla volta. Ogni piccolo gesto conta: una telefonata, una passeggiata, una cosa nuova imparata.\n\nNella tua area gratuita trovi «Il mio prossimo capitolo», un diario di una settimana per ripartire da te, insieme a tutti gli altri strumenti. Ti aspetto.\n\nOlga", "pulsante": "Iscriviti gratis"}, "en": {"oggetto": "Your next chapter", "testo": "Hi {nome},\n\nover these weeks I''ve written to you about documents, children, money and professionals. Today I want to talk about you.\n\nA separation isn''t only an ending: it''s also the start of a chapter you can write yourself, one step at a time. Every small gesture counts: a phone call, a walk, something new you''ve learned.\n\nIn your free area you''ll find \"My next chapter\", a one-week diary to start again from yourself, together with all the other tools. I''ll be waiting for you.\n\nOlga", "pulsante": "Sign up for free"}, "fr": {"oggetto": "Ton prochain chapitre", "testo": "Bonjour {nome},\n\nces dernières semaines, je t''ai écrit sur les documents, les enfants, l''argent et les professionnels. Aujourd''hui, je veux te parler de toi.\n\nUne séparation n''est pas seulement une fin : c''est aussi le début d''un chapitre que tu peux écrire toi-même, un pas après l''autre. Chaque petit geste compte : un appel, une promenade, une chose nouvelle apprise.\n\nDans ton espace gratuit, tu trouves « Mon prochain chapitre », un journal d''une semaine pour repartir de toi, avec tous les autres outils. Je t''attends.\n\nOlga", "pulsante": "Je m''inscris gratuitement"}, "ru": {"oggetto": "Твоя следующая глава", "testo": "Привет, {nome}!\n\nВсе эти недели я писала тебе о документах, детях, деньгах и специалистах. Сегодня хочу поговорить о тебе.\n\nРасставание — это не только конец, но и начало главы, которую ты можешь написать сама, шаг за шагом. Важен каждый маленький жест: звонок, прогулка, что-то новое, чему ты научилась.\n\nВ бесплатном кабинете есть «Моя следующая глава» — дневник на неделю, чтобы начать с себя, и все остальные инструменты. Жду тебя.\n\nОльга", "pulsante": "Зарегистрироваться бесплатно"}}'::jsonb)
on conflict (evento) do update set gruppo = excluded.gruppo, ordine = excluded.ordine, titolo = excluded.titolo,
  quando = excluded.quando, variabili = excluded.variabili, testi_suggeriti = excluded.testi_suggeriti;

-- ── Telegram: gruppi e canali collegati al bot di Nocanty ─────────
-- Per i gruppi/canali collegati i post escono da soli (il bot è amministratore); per gli altri si pubblica a mano.
alter table public.gruppi_community
  add column if not exists collegato        boolean not null default false,
  add column if not exists telegram_chat_id text,
  add column if not exists telegram_tipo    text,            -- gruppo | canale
  add column if not exists auto_newsletter  boolean not null default true,
  add column if not exists auto_articoli    boolean not null default true,
  add column if not exists auto_guide       boolean not null default true,
  add column if not exists guide_indice     int not null default 0,
  add column if not exists guide_ultima_il  timestamptz,
  add column if not exists ultimo_errore    text;
create unique index if not exists gruppi_community_chat on public.gruppi_community (telegram_chat_id) where telegram_chat_id is not null;

alter table public.post_gruppi add column if not exists telegram_message_id bigint, add column if not exists errore text;
alter table public.campagne_email add column if not exists telegram_inviata_il timestamptz;
alter table public.articoli_blog add column if not exists telegram_inviato_il timestamptz;
update public.campagne_email set telegram_inviata_il = now() where stato = 'inviata' and telegram_inviata_il is null;  -- le vecchie non partono
update public.articoli_blog set telegram_inviato_il = now() where stato = 'pubblicato' and telegram_inviato_il is null;

insert into public.impostazioni_sito (chiave, valore) values
  ('funzione_telegram_url', 'https://oatqjgvwndmfksxdfcby.supabase.co/functions/v1/telegram')
on conflict (chiave) do nothing;

-- ── Il giro automatico (ogni 10 minuti) chiama sempre la funzione email e, se ci sono gruppi collegati, quella di Telegram ──
create or replace function public.marketing_giro() returns void
language plpgsql security definer set search_path = public as $$
declare v_hook text; v_rich text; v_url text; v_key text; v_email text; v_tg text;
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

  -- email: newsletter, notifiche, guide richieste, inviti, serie, nuovi articoli (la funzione controlla da sola cosa c'è da fare)
  select valore into v_email from public.impostazioni_sito where chiave = 'funzione_email_url';
  if v_email is not null and v_key is not null then
    perform net.http_post(url := v_email, body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave-cron', v_key), timeout_milliseconds := 60000);
  end if;

  -- Telegram: post approvati, newsletter, nuovi articoli e guide nei gruppi/canali collegati
  select valore into v_tg from public.impostazioni_sito where chiave = 'funzione_telegram_url';
  if v_tg is not null and v_key is not null and exists (select 1 from public.gruppi_community where collegato and telegram_chat_id is not null) then
    perform net.http_post(url := v_tg, body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave-cron', v_key), timeout_milliseconds := 60000);
  end if;
end $$;

-- ── Registro accessi: anche chi rientra con la sessione già aperta (senza rifare il login) ──
alter table public.registro_accessi drop constraint if exists registro_accessi_evento_check;
alter table public.registro_accessi add constraint registro_accessi_evento_check check (evento in ('login', 'login_fallito', 'logout', 'rientro'));
create or replace function public.registra_accesso(p_evento text, p_email text, p_dispositivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_ip text;
begin
  if p_evento not in ('login', 'login_fallito', 'logout', 'rientro') then return; end if;
  if p_evento <> 'login_fallito' and auth.uid() is null then return; end if;
  begin v_ip := split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1); exception when others then v_ip := null; end;
  insert into public.registro_accessi (profile_id, email, evento, ip, dispositivo)
  values (case when p_evento = 'login_fallito' then null else auth.uid() end,
          left(lower(coalesce(p_email, (select email from public.profiles where id = auth.uid()))), 200), p_evento, left(v_ip, 60), left(p_dispositivo, 300));
exception when others then null;
end $$;
grant execute on function public.registra_accesso(text, text, text) to anon, authenticated;

-- ── Gruppi proposti dall'IA (ricerca settimanale di gruppi Telegram, Facebook… sul divorzio, in tutte le lingue) ──
alter table public.gruppi_community add column if not exists proposto_da text;
alter table public.gruppi_community drop constraint if exists gruppi_community_stato_check;
alter table public.gruppi_community add constraint gruppi_community_stato_check
  check (stato in ('proposto', 'nostro', 'da_contattare', 'messaggio_inviato', 'approvato', 'rifiutato'));

-- Numerino del menu «Gruppi e community»: post da pubblicare a mano (non i Telegram collegati, che escono da soli) + gruppi trovati dall'IA da valutare
create or replace function public.admin_contatori() returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare r jsonb := '{}'::jsonb; n int; oggi date := (now() at time zone 'Europe/Zurich')::date;
begin
  if not public.df_is_staff() then return r; end if;
  begin select count(*) into n from public.appuntamenti where (data_ora_inizio at time zone 'Europe/Zurich')::date = oggi; r := r || jsonb_build_object('calendario', n); exception when others then null; end;
  begin select count(*) into n from public.tickets where stato = 'aperto'; r := r || jsonb_build_object('assistenza', n); exception when others then null; end;
  begin select count(*) into n from public.professionisti where stato_verifica = 'in_attesa'; r := r || jsonb_build_object('professionisti', n); exception when others then null; end;
  begin select count(*) into n from public.notifiche_utente where profile_id = auth.uid() and not letta and link like '/dashboard/admin/vendite%'; r := r || jsonb_build_object('vendite', n); exception when others then null; end;
  begin
    select (select count(distinct coalesce(gruppo_id, id)) from public.articoli_blog where stato = 'da_approvare')
         + (select count(*) from public.post_social where stato = 'da_approvare')
         + (select count(*) from public.campagne_email where stato = 'da_approvare')
         + (select count(*) from public.post_gruppi where stato = 'da_approvare') into n;
    r := r || jsonb_build_object('contenuti', n);
  exception when others then null; end;
  begin select (select count(*) from public.post_gruppi p join public.gruppi_community g on g.id = p.gruppo_id where p.stato = 'da_pubblicare' and p.dal <= now() and not g.collegato)
              + (select count(*) from public.gruppi_community where stato = 'proposto') into n;
    r := r || jsonb_build_object('gruppi', n); exception when others then null; end;
  return r;
end $f$;
grant execute on function public.admin_contatori() to authenticated;

