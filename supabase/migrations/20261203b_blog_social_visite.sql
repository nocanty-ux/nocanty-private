-- Kit Pilota fase 2 (blog, post social, canali, visite, giro ogni 10 minuti), adattata a Nocanty.
insert into public.impostazioni_sito (chiave, valore) values
  ('deploy_hook_url', null),
  ('parole_vietate', 'diventa ricco,guadagno garantito,guadagni garantiti,soldi facili,metodo infallibile,il segreto,successo garantito,rendita passiva garantita'),
  ('linee_editoriali', $l$CHI SIAMO
Nocanty è il marchio di Antonio Nocera, Business Coach e Venture Architect (Lugano). Aiuta chi ha un'idea di impresa a capire se regge prima di spendere, con il metodo del libro «Il problema milionario» in 6 fasi: mercato ricco, micronicchia, soluzione, struttura, metodo commerciale, mentalità in azione.

A CHI PARLIAMO
Imprenditori e aspiranti imprenditori con un'idea (o un'attività da rilanciare) che vogliono metodo, non motivazione vuota.

TONO
Antonio in prima persona: diretto, concreto, caldo, senza enfasi. Esempi pratici. Frasi brevi.

REGOLE
- Mai promesse di guadagno o cifre garantite.
- Niente consigli legali o fiscali: si rimanda a un professionista.
- Mai nomi di clienti o casi reali riconoscibili.
- Niente tono da guru («segreto», «metodo infallibile»).
- Ogni articolo chiude con un invito: presentare la propria idea (https://www.nocanty.com/business-coaching) o iscriversi alla newsletter.

FORMATO ARTICOLI
- 900–1500 parole (HTML: h2, h3, p, ul, li, strong, a). Niente h1.
- Titolo massimo 70 caratteri; estratto massimo 155.
- 2 lingue: italiano (originale) e inglese adattato.$l$),
  ('linee_editoriali_pro', $l$ACADEMY
Pubblico: chi vuole imparare a costruire un'impresa con i corsi dell'Academy di Nocanty. Tono da insegnante pratico: un concetto per volta, esercizi, esempi. Stesse regole: niente promesse di guadagno, niente consigli legali o fiscali, niente nomi di clienti, niente tono da guru. Chiusura: invito a scoprire l'Academy (https://www.nocanty.com/academy) o a scaricare la guida gratuita.$l$)
on conflict (chiave) do nothing;
-- 3. Post social
-- ─────────────────────────────────────────────────────────────
create table if not exists public.post_social (
  id uuid primary key default gen_random_uuid(),
  articolo_id uuid references public.articoli_blog(id) on delete set null, -- articolo (versione italiana) da cui nasce
  canale text not null check (canale in ('facebook', 'instagram', 'tiktok', 'linkedin')),
  lingua text not null default 'it' check (lingua in ('it', 'en')),
  testo text not null,
  immagine_url text,            -- immagine singola (Facebook, Instagram, LinkedIn)
  immagini text[],              -- carosello (TikTok, Instagram)
  link text,                    -- se vuoto: l'articolo nella stessa lingua
  stato text not null default 'da_approvare'
    check (stato in ('bozza', 'da_approvare', 'programmato', 'pubblicato', 'errore', 'scartato')),
  programmato_il timestamptz not null,
  pubblicato_il timestamptz,
  id_esterno text,
  link_esterno text,
  errore text,
  tentativi int not null default 0,
  fonte text not null default 'claude',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists post_social_uscita_idx on public.post_social (stato, programmato_il);
alter table public.post_social enable row level security;
create policy post_social_admin on public.post_social for all using (public.df_is_admin()) with check (public.df_is_admin());

-- ─────────────────────────────────────────────────────────────
-- 4. Canali social (dati visibili) + credenziali (solo server)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.canali_social (
  canale text primary key check (canale in ('facebook', 'instagram', 'tiktok', 'linkedin')),
  collegato boolean not null default false,
  account_id text,
  account_nome text,
  lingue text[] not null default '{it}', -- lingue pubblicate su questo canale
  follower int,
  token_scade_il timestamptz,
  ultimo_errore text,
  aggiornato_il timestamptz not null default now()
);
insert into public.canali_social (canale) values ('facebook'), ('instagram'), ('tiktok'), ('linkedin')
on conflict (canale) do nothing;
alter table public.canali_social enable row level security;
create policy canali_social_admin on public.canali_social for all using (public.df_is_admin()) with check (public.df_is_admin());

-- Le chiavi di accesso: nessuna policy = leggibili solo dal server (service role)
create table if not exists public.canali_social_segreti (
  canale text primary key references public.canali_social(canale) on delete cascade,
  access_token text,
  refresh_token text,
  aggiornato_il timestamptz not null default now()
);
alter table public.canali_social_segreti enable row level security;

create or replace function public.salva_credenziali_canale(p_canale text, p_account_id text, p_account_nome text,
  p_access_token text, p_refresh_token text default null, p_scade_il timestamptz default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.df_is_admin() then raise exception 'Solo admin'; end if;
  insert into public.canali_social_segreti (canale, access_token, refresh_token, aggiornato_il)
  values (p_canale, p_access_token, p_refresh_token, now())
  on conflict (canale) do update set access_token = excluded.access_token,
    refresh_token = coalesce(excluded.refresh_token, canali_social_segreti.refresh_token), aggiornato_il = now();
  update public.canali_social set collegato = true, account_id = p_account_id, account_nome = p_account_nome,
    token_scade_il = p_scade_il, ultimo_errore = null, aggiornato_il = now() where canale = p_canale;
end $$;

create or replace function public.scollega_canale(p_canale text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.df_is_admin() then raise exception 'Solo admin'; end if;
  delete from public.canali_social_segreti where canale = p_canale;
  update public.canali_social set collegato = false, token_scade_il = null, aggiornato_il = now() where canale = p_canale;
end $$;

-- ─────────────────────────────────────────────────────────────
-- 5. Contatore visite senza cookie
-- ─────────────────────────────────────────────────────────────
create table if not exists public.visite_pagine (
  giorno date not null,
  pagina text not null,
  fonte text not null,
  visite int not null default 0,
  primary key (giorno, pagina, fonte)
);
alter table public.visite_pagine enable row level security;
create policy visite_admin on public.visite_pagine for select using (public.df_is_admin());

create or replace function public.registra_visita(p_pagina text, p_fonte text) returns void
language plpgsql security definer set search_path = public as $$
declare v_pagina text := left(split_part(coalesce(p_pagina, '/'), '?', 1), 200);
        v_fonte text := lower(left(coalesce(p_fonte, 'diretto'), 30));
begin
  if v_pagina !~ '^/' or v_pagina ~ '^/(dashboard|admin|login|password|reset)' then return; end if;
  if v_fonte not in ('google', 'instagram', 'facebook', 'tiktok', 'linkedin', 'whatsapp', 'diretto') then v_fonte := 'altro'; end if;
  insert into public.visite_pagine (giorno, pagina, fonte, visite)
  values ((now() at time zone 'Europe/Zurich')::date, v_pagina, v_fonte, 1)
  on conflict (giorno, pagina, fonte) do update set visite = visite_pagine.visite + 1;
end $$;
grant execute on function public.registra_visita(text, text) to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- 6. Uscite automatiche e ricostruzione del sito
-- ─────────────────────────────────────────────────────────────
-- Ogni modifica a un articolo pubblicato (o che diventa/smette di essere pubblicato) chiede una ricostruzione.
create or replace function public.articoli_blog_segna_rigenera() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'DELETE' and old.stato = 'pubblicato')
     or (tg_op <> 'DELETE' and (new.stato = 'pubblicato' or (tg_op = 'UPDATE' and old.stato = 'pubblicato'))) then
    insert into public.impostazioni_sito (chiave, valore, aggiornato_il) values ('rigenera_richiesta', now()::text, now())
    on conflict (chiave) do update set valore = now()::text, aggiornato_il = now();
  end if;
  return null;
end $$;
drop trigger if exists articoli_blog_segna_rigenera on public.articoli_blog;
create trigger articoli_blog_segna_rigenera after insert or update or delete on public.articoli_blog
  for each row execute function public.articoli_blog_segna_rigenera();

-- Il giro automatico (ogni 10 minuti):
--  a) gli articoli programmati con l'orario passato diventano pubblicati;
--  b) se serve, chiama il deploy hook di Vercel (al massimo una volta ogni giro, dopo 2 minuti di calma);
--  c) chiama la funzione che pubblica i post social in scadenza.
create or replace function public.marketing_giro() returns void
language plpgsql security definer set search_path = public as $$
declare v_hook text; v_rich text; v_url text; v_key text;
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
          or (extract(hour from now() at time zone 'utc') = 5 and extract(minute from now()) < 10)) then -- 1 volta al giorno: follower
    perform net.http_post(url := v_url, body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave-cron', v_key));
  end if;
end $$;

-- L'admin può chiedere subito la ricostruzione (bottone nel pannello)
create or replace function public.rigenera_sito() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.df_is_admin() then raise exception 'Solo admin'; end if;
  insert into public.impostazioni_sito (chiave, valore, aggiornato_il) values ('rigenera_richiesta', (now() - interval '5 minutes')::text, now())
  on conflict (chiave) do update set valore = (now() - interval '5 minutes')::text, aggiornato_il = now();
  perform public.marketing_giro();
end $$;

select cron.schedule('nocanty-marketing-giro', '*/10 * * * *', $$select public.marketing_giro()$$);

