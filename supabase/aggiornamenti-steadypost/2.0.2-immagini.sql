-- SteadyPost 2.0.2 — Immagini dei post create con l'IA (il Graphic Designer del team)
-- Tre modi: foto gratuite (come prima), create con l'IA (budget al mese), misto (IA solo per i post scelti).
-- Servizi: fal.ai (più modelli con una chiave), OpenAI GPT Image, Google Nano Banana. Il budget finito ferma
-- le immagini IA e il direttore chiede in chat: alzare il budget (Sì) o foto gratuite fino al mese dopo.
-- Si può applicare più volte.

-- ── 1. Impostazioni (si cambiano in Impostazioni → Intelligenza artificiale → Immagini dei post)
insert into public.mkt_impostazioni (chiave, valore) values
  ('immagini', '{"modo": "gratuite", "servizio": "fal", "qualita": "media", "budget_mese": 20, "per": ["promozioni", "caroselli", "annunci"],
    "costi": {"economica": 0.01, "media": 0.04, "migliore": 0.15},
    "modelli": {"fal": {"economica": "fal-ai/flux/schnell", "media": "fal-ai/flux/dev", "migliore": "fal-ai/flux-pro/v1.1"},
                "openai": {"economica": "gpt-image-1:low", "media": "gpt-image-1:medium", "migliore": "gpt-image-1:high"},
                "google": {"economica": "gemini-2.5-flash-image", "media": "gemini-2.5-flash-image", "migliore": "gemini-3-pro-image-preview"}}}')
on conflict (chiave) do nothing;

create or replace function public.mkt_immagini_conf() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select case when valore ~ '^\s*\{' then valore::jsonb end from public.mkt_impostazioni where chiave = 'immagini'), '{}'::jsonb)
$$;
revoke all on function public.mkt_immagini_conf() from public, anon;
grant execute on function public.mkt_immagini_conf() to authenticated, service_role;

-- Salva solo i campi conosciuti, con valori ammessi (chi ha il permesso Impostazioni, o il server)
create or replace function public.mkt_immagini_imposta(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb := public.mkt_immagini_conf(); k text;
begin
  if auth.uid() is not null and not public.mkt_ha_permesso('impostazioni') then raise exception 'Serve il permesso Impostazioni' using errcode = '42501'; end if;
  if auth.uid() is null and coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'supabase_admin') then raise exception 'Non autorizzato' using errcode = '42501'; end if;
  if p ? 'modo' then if p ->> 'modo' not in ('gratuite', 'ia', 'misto') then raise exception 'Modo non valido'; end if; v := v || jsonb_build_object('modo', p ->> 'modo'); end if;
  if p ? 'servizio' then if p ->> 'servizio' not in ('fal', 'openai', 'google') then raise exception 'Servizio non valido'; end if; v := v || jsonb_build_object('servizio', p ->> 'servizio'); end if;
  if p ? 'qualita' then if p ->> 'qualita' not in ('economica', 'media', 'migliore') then raise exception 'Qualità non valida'; end if; v := v || jsonb_build_object('qualita', p ->> 'qualita'); end if;
  if p ? 'budget_mese' then v := v || jsonb_build_object('budget_mese', least(greatest(coalesce((p ->> 'budget_mese')::numeric, 0), 0), 10000)); end if;
  if p ? 'per' then
    v := v || jsonb_build_object('per', coalesce((select jsonb_agg(e) from jsonb_array_elements_text(case when jsonb_typeof(p -> 'per') = 'array' then p -> 'per' else '[]' end) e
                                                where e in ('promozioni', 'caroselli', 'annunci', 'copertine')), '[]'::jsonb));
  end if;
  if p ? 'pausa_fino' then v := v || jsonb_build_object('pausa_fino', p -> 'pausa_fino'); end if;
  insert into public.mkt_impostazioni (chiave, valore, aggiornato_il) values ('immagini', v::text, now())
  on conflict (chiave) do update set valore = excluded.valore, aggiornato_il = now();
  return v;
end $$;
revoke all on function public.mkt_immagini_imposta(jsonb) from public, anon;
grant execute on function public.mkt_immagini_imposta(jsonb) to authenticated, service_role;

-- ── 2. Coda e registro delle immagini (una riga per immagine chiesta, con il costo)
create table if not exists public.mkt_immagini_ia (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null check (tipo in ('post', 'articolo', 'annuncio')),
  rif         uuid not null,                         -- id del post o dell'annuncio, gruppo_id dell'articolo
  lavoro_id   uuid,
  prompt      text not null,                         -- la scena in inglese, scritta dallo specialista
  tono        text,
  formato     text not null default '1x1',
  stato       text not null default 'da_fare' check (stato in ('da_fare', 'in_corso', 'fatta', 'attesa_budget', 'gratuita', 'errore', 'bocciata')),
  servizio    text,
  modello     text,
  costo       numeric(8,3) not null default 0,
  url         text,
  tentativi   int not null default 0,
  errore      text,
  creata_il   timestamptz not null default now(),
  fatta_il    timestamptz
);
alter table public.mkt_immagini_ia add column if not exists tono text;
create index if not exists mkt_immagini_ia_stato on public.mkt_immagini_ia (stato, creata_il);
create index if not exists mkt_immagini_ia_rif on public.mkt_immagini_ia (tipo, rif);
alter table public.mkt_immagini_ia enable row level security;
drop policy if exists mkt_immagini_ia_leggi on public.mkt_immagini_ia;
create policy mkt_immagini_ia_leggi on public.mkt_immagini_ia for select to authenticated using (public.mkt_ha_permesso('marketing'));
grant select on public.mkt_immagini_ia to authenticated;
grant all on public.mkt_immagini_ia to service_role;

-- Stato dell'immagine sul contenuto (per «Immagine IA in preparazione» in Da approvare)
alter table public.mkt_post_social add column if not exists immagine_ia text;
alter table public.mkt_articoli_blog add column if not exists immagine_ia text;
do $$ begin
  if to_regclass('public.mkt_annunci') is not null then execute 'alter table public.mkt_annunci add column if not exists immagine_ia text'; end if;
end $$;

-- Cartella pubblica delle immagini create (Supabase Storage)
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('mkt-immagini', 'mkt-immagini', true) on conflict (id) do nothing;
  end if;
end $$;

-- ── 3. Budget: speso nel mese e prenotazione atomica di un'immagine
create or replace function public.mkt_immagini_speso_mese() returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(costo), 0) from public.mkt_immagini_ia where stato in ('in_corso', 'fatta', 'bocciata') and creata_il >= date_trunc('month', now())
$$;
revoke all on function public.mkt_immagini_speso_mese() from public, anon;
grant execute on function public.mkt_immagini_speso_mese() to authenticated, service_role;

-- 'ok' = si fa; 'gratuita' = modo gratuite o pausa fino al mese dopo; 'budget' = budget finito (il direttore chiede una volta al mese)
create or replace function public.mkt_immagini_prenota(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c jsonb := public.mkt_immagini_conf(); v_costo numeric; v_conv uuid; v_n int; v_budget numeric;
begin
  perform pg_advisory_xact_lock(hashtext('mkt_immagini_budget'));
  if coalesce(c ->> 'modo', 'gratuite') = 'gratuite' or (c ->> 'pausa_fino' is not null and now() < (c ->> 'pausa_fino')::date) then
    update public.mkt_immagini_ia set stato = 'gratuita' where id = p_id and stato = 'da_fare';
    return 'gratuita';
  end if;
  v_costo := coalesce((c -> 'costi' ->> coalesce(c ->> 'qualita', 'media'))::numeric, 0.04);
  v_budget := coalesce((c ->> 'budget_mese')::numeric, 0);
  if public.mkt_immagini_speso_mese() + v_costo > v_budget then
    update public.mkt_immagini_ia set stato = 'attesa_budget' where id = p_id and stato = 'da_fare';
    -- il direttore chiede una volta sola al mese, con due proposte che aspettano il «Sì»
    if not exists (select 1 from public.mkt_azioni where tipo in ('budget_immagini', 'immagini_gratuite') and creata_il >= date_trunc('month', now()) and stato = 'proposta') then
      select count(*) into v_n from public.mkt_immagini_ia where stato in ('attesa_budget', 'da_fare');
      insert into public.mkt_conversazioni (tipo, titolo) values ('revisione', 'Immagini: budget del mese finito') returning id into v_conv;
      perform public.mkt_direttore_risponde(v_conv,
        'Il budget delle immagini create con l''IA di questo mese è finito (' || v_budget || ' €). Ci sono ' || v_n || ' immagini da fare: mi fermo finché non decidi. Intanto i contenuti hanno una foto gratuita.',
        jsonb_build_array(
          jsonb_build_object('tipo', 'budget_immagini', 'dati', jsonb_build_object('budget_mese', ceil(greatest(v_budget, 10) * 1.5)), 'descrizione', 'Alzare il budget delle immagini a ' || ceil(greatest(v_budget, 10) * 1.5) || ' € al mese'),
          jsonb_build_object('tipo', 'immagini_gratuite', 'dati', '{}'::jsonb, 'descrizione', 'Usare le foto gratuite fino all''inizio del mese prossimo')));
    end if;
    return 'budget';
  end if;
  update public.mkt_immagini_ia set stato = 'in_corso', costo = v_costo, servizio = c ->> 'servizio', tentativi = tentativi + 1 where id = p_id and stato = 'da_fare';
  if not found then return 'già presa'; end if;
  return 'ok';
end $$;
revoke all on function public.mkt_immagini_prenota(uuid) from public, anon, authenticated;
grant execute on function public.mkt_immagini_prenota(uuid) to service_role;

-- Per il pannello: modo, budget, speso, quante fatte, quante in attesa
create or replace function public.mkt_immagini_stato() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.mkt_ha_permesso('marketing') then null else
    public.mkt_immagini_conf() || jsonb_build_object(
      'speso_mese', public.mkt_immagini_speso_mese(),
      'fatte_mese', (select count(*) from public.mkt_immagini_ia where stato = 'fatta' and creata_il >= date_trunc('month', now())),
      'da_fare', (select count(*) from public.mkt_immagini_ia where stato in ('da_fare', 'in_corso')),
      'attesa_budget', (select count(*) from public.mkt_immagini_ia where stato = 'attesa_budget'),
      'errori_7g', (select count(*) from public.mkt_immagini_ia where stato = 'errore' and creata_il > now() - interval '7 days')) end
$$;
revoke all on function public.mkt_immagini_stato() from public, anon;
grant execute on function public.mkt_immagini_stato() to authenticated;

-- Sveglia della funzione mkt-immagini (come per l'IA e il CRM)
create or replace function public.mkt_immagini_sveglia() returns void
language plpgsql security definer set search_path = public as $$
declare v_key text; v_base text;
begin
  if not exists (select 1 from public.mkt_immagini_ia where stato = 'da_fare') then return; end if;
  select valore into v_key from public.mkt_impostazioni where chiave = 'chiave_cron';
  select regexp_replace(coalesce(valore, ''), '/functions/v1/.*$', '') into v_base from public.mkt_impostazioni where chiave = 'funzione_email_url';
  if v_key is null or coalesce(v_base, '') = '' then return; end if;
  begin
    perform net.http_post(url := v_base || '/functions/v1/mkt-immagini', body := '{"azione": "giro"}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave-cron', v_key), timeout_milliseconds := 5000);
  exception when others then null; end;
end $$;
revoke all on function public.mkt_immagini_sveglia() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mkt-immagini';
    perform cron.schedule('mkt-immagini', '*/10 * * * *', 'select public.mkt_immagini_sveglia()');
  end if;
end $$;

-- ── 4. Le due decisioni nuove del direttore (aspettano il «Sì»; il budget spetta a chi ha il permesso Impostazioni)
create or replace function public.mkt_azione_richiede_ok(p_tipo text) returns boolean
language sql immutable as $$ select p_tipo in ('regola_aggiungi', 'regola_togli', 'limiti', 'obiettivi', 'modalita', 'budget_campagna', 'budget_immagini', 'immagini_gratuite') $$;

create or replace function public.mkt_azione_esegui(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare a record; v jsonb; v_chiave text; r text; n int; x jsonb; v_lim jsonb;
begin
  select * into a from public.mkt_azioni where id = p_id for update;
  if a.id is null or a.stato <> 'proposta' then return 'già decisa'; end if;
  v_chiave := case when a.dati ->> 'pubblico' = 'secondo' then 'marketing_ia_pro' else 'marketing_ia' end;
  select case when valore ~ '^\s*\{' then valore::jsonb else '{}'::jsonb end into v from public.mkt_impostazioni where chiave = v_chiave;
  v := coalesce(v, '{}'::jsonb);
  if a.tipo = 'istruzione' then
    v := jsonb_set(v, '{note}', to_jsonb(trim(both from coalesce(v ->> 'note', '') || E'\n' || coalesce(a.dati ->> 'testo', ''))));
    r := 'Istruzione aggiunta per la prossima settimana';
  elsif a.tipo = 'regola_aggiungi' then
    if length(coalesce(a.dati ->> 'testo', '')) < 3 then raise exception 'Regola vuota'; end if;
    v := jsonb_set(v, '{regole}', coalesce(v -> 'regole', '[]'::jsonb) || to_jsonb(left(a.dati ->> 'testo', 300)));
    r := 'Regola fissa aggiunta';
  elsif a.tipo = 'regola_togli' then
    v := jsonb_set(v, '{regole}', coalesce((select jsonb_agg(e) from jsonb_array_elements(coalesce(v -> 'regole', '[]')) e where e #>> '{}' <> a.dati ->> 'testo'), '[]'::jsonb));
    r := 'Regola fissa tolta';
  elsif a.tipo = 'limiti' then
    -- solo numeri in limiti ragionevoli
    v_lim := coalesce(v -> 'limiti', '{}'::jsonb);
    for x in select jsonb_build_object('k', key, 'v', value) from jsonb_each(coalesce(a.dati -> 'limiti', '{}')) loop
      if x ->> 'k' = 'post_canale' then
        v_lim := jsonb_set(v_lim, '{post_canale}', coalesce(v_lim -> 'post_canale', '{}'::jsonb) ||
          (select coalesce(jsonb_object_agg(key, least(greatest((value #>> '{}')::int, 0), 5)), '{}'::jsonb) from jsonb_each(x -> 'v') where key in ('facebook', 'instagram', 'linkedin', 'tiktok')));
      elsif x ->> 'k' in ('articoli', 'newsletter', 'post_giorno', 'post_settimana') then
        v_lim := jsonb_set(v_lim, array[x ->> 'k'], to_jsonb(least(greatest((x #>> '{v}')::int, 0), 14)));
      end if;
    end loop;
    v := jsonb_set(v, '{limiti}', v_lim);
    r := 'Limiti cambiati';
  elsif a.tipo = 'obiettivi' then
    v := jsonb_set(v, '{obiettivi}', coalesce(v -> 'obiettivi', '{}'::jsonb) ||
      (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(coalesce(a.dati -> 'obiettivi', '{}')) where value #>> '{}' in ('alta', 'media', 'no')));
    r := 'Obiettivi cambiati';
  elsif a.tipo = 'modalita' then
    -- un solo interruttore per tutto il marketing
    update public.mkt_impostazioni set valore = jsonb_set(case when valore ~ '^\s*\{' then valore::jsonb else '{}'::jsonb end, '{attivo}', to_jsonb(coalesce((a.dati ->> 'attivo')::boolean, false)))::text, aggiornato_il = now()
     where chiave in ('marketing_ia', 'marketing_ia_pro');
    update public.mkt_azioni set stato = 'eseguita', esito = 'Marketing in ' || case when (a.dati ->> 'attivo')::boolean then 'Automatico' else 'Manuale' end, deciso_il = coalesce(deciso_il, now()) where id = p_id;
    return 'ok';
  elsif a.tipo = 'contenuto' then
    -- un post, un articolo o una newsletter chiesto in chat: lo prepara lo specialista, poi va in Da approvare
    if coalesce(a.dati ->> 'cosa', 'post') not in ('post', 'articolo', 'newsletter') then raise exception 'Contenuto sconosciuto'; end if;
    insert into public.mkt_richieste_ia (tipo, canale, pubblico, creata_da, dati)
    values ('su_richiesta', a.dati ->> 'canale', case when a.dati ->> 'pubblico' = 'secondo' then 'secondo' else 'principale' end, a.deciso_da,
            a.dati || jsonb_build_object('conversazione_id', a.conversazione_id));
    perform public.mkt_ia_sveglia();
    update public.mkt_azioni set stato = 'eseguita', esito = 'Chiesto allo specialista: arriva in Da approvare', deciso_il = coalesce(deciso_il, now()) where id = p_id;
    return 'ok';
  elsif a.tipo = 'esegui' then
    if coalesce(a.dati ->> 'ruolo', 'social') not in ('riunione', 'analisi', 'data', 'concorrenti', 'piano', 'seo', 'email', 'social', 'post', 'gruppi', 'annunci') then raise exception 'Specialista sconosciuto'; end if;
    if exists (select 1 from public.mkt_ia_lavori where tipo = 'settimana' and stato in ('in_coda', 'in_corso')) then r := 'Il team sta già lavorando';
    else
      insert into public.mkt_ia_lavori (tipo, passi, manuale)
      values ('settimana', case when a.dati ->> 'ruolo' = 'riunione' then '[]'::jsonb else jsonb_build_array(case coalesce(a.dati ->> 'ruolo', 'social') when 'social' then 'post:*' when 'post' then 'post:*' when 'data' then 'analisi' else a.dati ->> 'ruolo' end, 'controllo', 'chiusura') end,
              not coalesce((select (valore::jsonb->>'attivo')::boolean from public.mkt_impostazioni where chiave = 'marketing_ia' and valore ~ '^\s*\{'), false));
      perform public.mkt_ia_sveglia();
      r := 'Lavoro avviato';
    end if;
    update public.mkt_azioni set stato = 'eseguita', esito = r, deciso_il = coalesce(deciso_il, now()) where id = p_id;
    return 'ok';
  elsif a.tipo = 'budget_campagna' then
    if to_regclass('public.mkt_campagne_pubblicita') is null then raise exception 'Le campagne a pagamento non sono installate'; end if;
    n := least(greatest(coalesce((a.dati ->> 'budget_giorno')::numeric, 0), 1), coalesce(nullif(public.mkt_impostazione_int('pubblicita_budget_giorno_max', 0), 0), 100000))::int;
    -- solo campagne non ancora caricate su Meta: per quelle già caricate il budget si cambia con una campagna nuova
    execute 'update public.mkt_campagne_pubblicita set budget_giorno = $1, stato = ''da_approvare'' where id = $2 and stato in (''bozza'', ''da_approvare'', ''rifiutata'') and id_esterno is null' using n, (a.dati ->> 'campagna_id')::uuid;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'Il budget si cambia solo su una campagna non ancora partita (bozza o da approvare)'; end if;
    update public.mkt_azioni set stato = 'eseguita', esito = 'Budget al giorno cambiato: la campagna va riapprovata in Contenuti → Campagne', deciso_il = coalesce(deciso_il, now()) where id = p_id;
    return 'ok';
  elsif a.tipo = 'budget_immagini' then
    -- immagini create con l'IA: nuovo budget del mese, e quelle in attesa ripartono
    n := least(greatest(coalesce((a.dati ->> 'budget_mese')::numeric, 0), 1), 10000)::int;
    perform public.mkt_immagini_imposta(jsonb_build_object('budget_mese', n, 'pausa_fino', null));
    update public.mkt_immagini_ia set stato = 'da_fare' where stato = 'attesa_budget';
    perform public.mkt_immagini_sveglia();
    update public.mkt_azioni set stato = 'eseguita', esito = 'Budget delle immagini: ' || n || ' € al mese', deciso_il = coalesce(deciso_il, now()) where id = p_id;
    -- le due strade sono alternative: scelta una, l'altra si chiude
    update public.mkt_azioni set stato = 'rifiutata', esito = 'Scelta l''altra strada', deciso_il = now() where tipo = 'immagini_gratuite' and stato = 'proposta';
    return 'ok';
  elsif a.tipo = 'immagini_gratuite' then
    -- fino al mese dopo foto gratuite: quelle in attesa tengono la foto gratuita già messa
    perform public.mkt_immagini_imposta(jsonb_build_object('pausa_fino', to_char(date_trunc('month', now()) + interval '1 month', 'YYYY-MM-DD')));
    update public.mkt_immagini_ia set stato = 'gratuita' where stato in ('attesa_budget', 'da_fare');
    update public.mkt_azioni set stato = 'eseguita', esito = 'Foto gratuite fino all''inizio del mese prossimo', deciso_il = coalesce(deciso_il, now()) where id = p_id;
    update public.mkt_azioni set stato = 'rifiutata', esito = 'Scelta l''altra strada', deciso_il = now() where tipo = 'budget_immagini' and stato = 'proposta';
    return 'ok';
  else
    raise exception 'Azione sconosciuta: %', a.tipo;
  end if;
  update public.mkt_impostazioni set valore = v::text, aggiornato_il = now() where chiave = v_chiave;
  if not found then insert into public.mkt_impostazioni (chiave, valore, aggiornato_il) values (v_chiave, v::text, now()); end if;
  update public.mkt_azioni set stato = 'eseguita', esito = r, deciso_il = coalesce(deciso_il, now()) where id = p_id;
  return 'ok';
end $$;
revoke all on function public.mkt_azione_esegui(uuid) from public, anon, authenticated;

create or replace function public.mkt_azione_decidi(p_id uuid, p_si boolean, p_utente uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare a record; v_chi uuid := coalesce(auth.uid(), p_utente); r text;
begin
  -- dal pannello decide l'utente collegato; p_utente lo passano solo le funzioni del server (Telegram, WhatsApp)
  if auth.uid() is null and coalesce(auth.role(), '') <> 'service_role' then raise exception 'Non autorizzato' using errcode = '42501'; end if;
  if auth.uid() is not null and p_utente is not null and p_utente <> auth.uid() then raise exception 'Non autorizzato' using errcode = '42501'; end if;
  select * into a from public.mkt_azioni where id = p_id;
  if a.id is null then raise exception 'Azione non trovata'; end if;
  if a.stato <> 'proposta' then return 'già decisa'; end if;
  if not exists (select 1 from public.mkt_staff s where s.utente_id = v_chi and (s.ruolo = 'admin' or 'marketing' = any(coalesce(s.permessi, '{}')))) then raise exception 'Non hai il permesso Marketing' using errcode = '42501'; end if;
  if a.tipo in ('budget_campagna', 'modalita', 'budget_immagini') and not exists (select 1 from public.mkt_staff s where s.utente_id = v_chi and (s.ruolo = 'admin' or 'impostazioni' = any(coalesce(s.permessi, '{}')))) then
    raise exception 'Questa decisione spetta a chi ha il permesso Impostazioni' using errcode = '42501'; end if;
  update public.mkt_azioni set deciso_da = v_chi, deciso_il = now() where id = p_id;
  if not p_si then
    update public.mkt_azioni set stato = 'rifiutata', esito = 'No' where id = p_id;
    perform public.mkt_team_scrive(a.conversazione_id, 'sistema', '{}', 'No: «' || a.descrizione || '» non si fa.');
    return 'rifiutata';
  end if;
  begin
    r := public.mkt_azione_esegui(p_id);
  exception when others then
    update public.mkt_azioni set stato = 'errore', esito = left(sqlerrm, 300) where id = p_id;
    perform public.mkt_team_scrive(a.conversazione_id, 'sistema', '{}', 'Non si è potuto fare «' || a.descrizione || '»: ' || left(sqlerrm, 200));
    return 'errore';
  end;
  perform public.mkt_team_scrive(a.conversazione_id, 'sistema', '{}', 'Fatto: ' || a.descrizione || coalesce(' — ' || (select esito from public.mkt_azioni where id = p_id), ''));
  return 'eseguita';
end $$;
revoke all on function public.mkt_azione_decidi(uuid, boolean, uuid) from public, anon;
grant execute on function public.mkt_azione_decidi(uuid, boolean, uuid) to authenticated, service_role;

create or replace function public.mkt_direttore_risponde(p_conv uuid, p_testo text, p_azioni jsonb default '[]'::jsonb, p_destinatari text[] default '{cliente}') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_msg uuid; x jsonb; v_az uuid; v_tipi text[] := array['istruzione', 'regola_aggiungi', 'regola_togli', 'limiti', 'obiettivi', 'modalita', 'contenuto', 'esegui', 'budget_campagna', 'budget_immagini', 'immagini_gratuite'];
begin
  v_msg := public.mkt_team_scrive(p_conv, 'direttore', p_destinatari, p_testo);
  for x in select * from jsonb_array_elements(case when jsonb_typeof(p_azioni) = 'array' then p_azioni else '[]'::jsonb end) loop
    if not (x ->> 'tipo' = any(v_tipi)) or coalesce(x ->> 'descrizione', '') = '' then continue; end if;
    insert into public.mkt_azioni (conversazione_id, messaggio_id, tipo, dati, descrizione, richiede_ok)
    values (p_conv, v_msg, x ->> 'tipo', coalesce(x -> 'dati', '{}'::jsonb), left(x ->> 'descrizione', 300), public.mkt_azione_richiede_ok(x ->> 'tipo'))
    returning id into v_az;
    if not public.mkt_azione_richiede_ok(x ->> 'tipo') then
      begin perform public.mkt_azione_esegui(v_az);
      exception when others then update public.mkt_azioni set stato = 'errore', esito = left(sqlerrm, 300) where id = v_az; end;
    end if;
  end loop;
  return v_msg;
end $$;
revoke all on function public.mkt_direttore_risponde(uuid, text, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.mkt_direttore_risponde(uuid, text, jsonb, text[]) to service_role;
