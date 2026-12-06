-- SteadyPost 2.0.4 — correzioni dall'installazione su un'applicazione esistente
-- 1. mkt_giro(): la pubblicazione social aspetta fino a 120 secondi (prima 5: «Rotto» anche con i post usciti)
-- 2. Compito con l'abbonamento senza curl: mkt_ia_chiama() e mkt_ia_risposta() chiamano il motore dal database
--    (la chiave sta in mkt_impostazioni.chiave_marketing, nascosta al pannello)
-- 3. RLS scritta tabella per tabella (l'editor SQL di Supabase non vede quella attivata dentro i cicli)
-- Si può applicare più volte.

CREATE OR REPLACE FUNCTION public.mkt_giro() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare v_hook text; v_rich text; v_url text; v_key text; v_email text; v_tg text; v_id bigint; v_base text;
begin
  update public.mkt_articoli_blog set stato = 'pubblicato', pubblicato_il = coalesce(programmato_il, now())
    where stato = 'programmato' and programmato_il <= now();
  select valore into v_rich from public.mkt_impostazioni where chiave = 'rigenera_richiesta';
  select valore into v_hook from public.mkt_impostazioni where chiave = 'deploy_hook_url';
  if v_rich is not null and nullif(v_hook, '') is not null and v_rich::timestamptz < now() - interval '2 minutes' then
    perform net.http_post(url := v_hook, body := '{}'::jsonb);
    delete from public.mkt_impostazioni where chiave = 'rigenera_richiesta';
  end if;
  select valore into v_url from public.mkt_impostazioni where chiave = 'funzione_social_url';
  select valore into v_key from public.mkt_impostazioni where chiave = 'chiave_cron';
  if v_url is not null and v_key is not null
     and (exists (select 1 from public.mkt_post_social where stato = 'programmato' and programmato_il <= now())
          or (extract(hour from now() at time zone 'utc') = 5 and extract(minute from now()) < 10)) then
    -- 2.0.4: 120 secondi (con le immagini da generare la pubblicazione supera i 5 secondi predefiniti di pg_net)
    select net.http_post(url := v_url, body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave-cron', v_key), timeout_milliseconds := 120000) into v_id;
    insert into public.mkt_controlli_giro (request_id, funzione) values (v_id, 'social') on conflict do nothing;
  end if;
  select valore into v_email from public.mkt_impostazioni where chiave = 'funzione_email_url';
  if v_email is not null and v_key is not null then
    select net.http_post(url := v_email, body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave-cron', v_key), timeout_milliseconds := 60000) into v_id;
    insert into public.mkt_controlli_giro (request_id, funzione) values (v_id, 'email') on conflict do nothing;
  end if;
  select valore into v_tg from public.mkt_impostazioni where chiave = 'funzione_telegram_url';
  if v_tg is not null and v_key is not null and exists (select 1 from public.mkt_gruppi_community where collegato and telegram_chat_id is not null) then
    select net.http_post(url := v_tg, body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave-cron', v_key), timeout_milliseconds := 60000) into v_id;
    insert into public.mkt_controlli_giro (request_id, funzione) values (v_id, 'telegram') on conflict do nothing;
  end if;
  -- Una volta all'ora: Google (Search Console e Analytics) risponde?
  if v_key is not null and extract(minute from now()) < 10 then
    v_base := regexp_replace(coalesce(v_email, ''), '/functions/v1/.*$', '');
    if v_base <> '' then
      select net.http_post(url := v_base || '/functions/v1/mkt-google-dati', body := '{"giorni":1}'::jsonb,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave-cron', v_key), timeout_milliseconds := 60000) into v_id;
      insert into public.mkt_controlli_giro (request_id, funzione) values (v_id, 'google') on conflict do nothing;
    end if;
  end if;
  delete from public.mkt_controlli_giro where creato_il < now() - interval '3 days';
end $_$;
REVOKE ALL ON FUNCTION public.mkt_giro() FROM PUBLIC, anon, authenticated;

-- La chiave del motore resta nascosta al pannello, come chiave_cron
drop policy if exists mkt_impostazioni_marketing_leggi on public.mkt_impostazioni;
create policy mkt_impostazioni_marketing_leggi on public.mkt_impostazioni for select to authenticated
  using (public.mkt_ha_permesso('marketing') and chiave <> all (array['chiave_cron', 'deploy_hook_url', 'chiave_marketing']));
drop policy if exists mkt_impostazioni_impostazioni_leggi on public.mkt_impostazioni;
create policy mkt_impostazioni_impostazioni_leggi on public.mkt_impostazioni for select to authenticated
  using (public.mkt_ha_permesso('impostazioni') and chiave <> all (array['chiave_cron', 'deploy_hook_url', 'chiave_marketing']));
drop policy if exists mkt_impostazioni_marketing_aggiungi on public.mkt_impostazioni;
create policy mkt_impostazioni_marketing_aggiungi on public.mkt_impostazioni for insert to authenticated
  with check (public.mkt_ha_permesso('marketing') and chiave <> all (array['chiave_cron', 'deploy_hook_url', 'chiave_marketing', 'aggiunte', 'funzione_email_url', 'funzione_social_url', 'funzione_telegram_url', 'pubblicita_tetto_mese', 'pubblicita_budget_giorno_max']));
drop policy if exists mkt_impostazioni_marketing_cambia on public.mkt_impostazioni;
create policy mkt_impostazioni_marketing_cambia on public.mkt_impostazioni for update to authenticated
  using (public.mkt_ha_permesso('marketing') and chiave <> all (array['chiave_cron', 'deploy_hook_url', 'chiave_marketing', 'aggiunte', 'funzione_email_url', 'funzione_social_url', 'funzione_telegram_url', 'pubblicita_tetto_mese', 'pubblicita_budget_giorno_max']))
  with check (public.mkt_ha_permesso('marketing') and chiave <> all (array['chiave_cron', 'deploy_hook_url', 'chiave_marketing', 'aggiunte', 'funzione_email_url', 'funzione_social_url', 'funzione_telegram_url', 'pubblicita_tetto_mese', 'pubblicita_budget_giorno_max']));
drop policy if exists mkt_impostazioni_impostazioni_aggiungi on public.mkt_impostazioni;
create policy mkt_impostazioni_impostazioni_aggiungi on public.mkt_impostazioni for insert to authenticated
  with check (public.mkt_ha_permesso('impostazioni') and chiave <> all (array['chiave_cron', 'deploy_hook_url', 'chiave_marketing', 'aggiunte', 'funzione_email_url', 'funzione_social_url', 'funzione_telegram_url', 'pubblicita_tetto_mese', 'pubblicita_budget_giorno_max']));
drop policy if exists mkt_impostazioni_impostazioni_cambia on public.mkt_impostazioni;
create policy mkt_impostazioni_impostazioni_cambia on public.mkt_impostazioni for update to authenticated
  using (public.mkt_ha_permesso('impostazioni') and chiave <> all (array['chiave_cron', 'deploy_hook_url', 'chiave_marketing', 'aggiunte', 'funzione_email_url', 'funzione_social_url', 'funzione_telegram_url', 'pubblicita_tetto_mese', 'pubblicita_budget_giorno_max']))
  with check (public.mkt_ha_permesso('impostazioni') and chiave <> all (array['chiave_cron', 'deploy_hook_url', 'chiave_marketing', 'aggiunte', 'funzione_email_url', 'funzione_social_url', 'funzione_telegram_url', 'pubblicita_tetto_mese', 'pubblicita_budget_giorno_max']));

-- Il compito con l'abbonamento chiama il motore (mkt-bozze) dal database, con pg_net:
--   select public.mkt_ia_chiama('GET', 'lavoro=1');                → numero della richiesta
--   select public.mkt_ia_risposta(<numero>);                       → pronta, stato, corpo (pronta = false: riprova tra qualche secondo)
--   select public.mkt_ia_chiama('POST', '', '<json del passo>'::jsonb);
-- Servono la chiave in mkt_impostazioni ('chiave_marketing', uguale al segreto CHIAVE_MARKETING) e funzione_email_url.
create or replace function public.mkt_ia_chiama(p_metodo text, p_query text default 'lavoro=1', p_corpo jsonb default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_key text; v_base text; v_url text; v_h jsonb;
begin
  select valore into v_key from public.mkt_impostazioni where chiave = 'chiave_marketing';
  select regexp_replace(coalesce(valore, ''), '/functions/v1/.*$', '') into v_base from public.mkt_impostazioni where chiave = 'funzione_email_url';
  if coalesce(v_key, '') = '' then raise exception 'Manca chiave_marketing in mkt_impostazioni (uguale al segreto CHIAVE_MARKETING)'; end if;
  if coalesce(v_base, '') = '' then raise exception 'Manca funzione_email_url in mkt_impostazioni'; end if;
  v_url := v_base || '/functions/v1/mkt-bozze' || case when coalesce(p_query, '') = '' then '' else '?' || ltrim(p_query, '?') end;
  v_h := jsonb_build_object('Content-Type', 'application/json', 'x-chiave-marketing', v_key);
  if upper(p_metodo) = 'GET' then
    return net.http_get(url := v_url, headers := v_h, timeout_milliseconds := 60000);
  elsif upper(p_metodo) = 'POST' then
    return net.http_post(url := v_url, body := coalesce(p_corpo, '{}'::jsonb), headers := v_h, timeout_milliseconds := 120000);
  end if;
  raise exception 'Metodo non valido: usa GET o POST';
end $$;
revoke all on function public.mkt_ia_chiama(text, text, jsonb) from public, anon, authenticated;

create or replace function public.mkt_ia_risposta(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select status_code, content, timed_out, error_msg into r from net._http_response where id = p_id;
  if not found then return jsonb_build_object('pronta', false); end if;
  return jsonb_build_object('pronta', true, 'stato', r.status_code, 'scaduta', coalesce(r.timed_out, false), 'errore', r.error_msg,
    'corpo', case when coalesce(r.content, '') ~ '^\s*[\[{]' then r.content::jsonb else to_jsonb(r.content) end);
end $$;
revoke all on function public.mkt_ia_risposta(bigint) from public, anon, authenticated;

-- RLS scritta per esteso sulle tabelle del direttore (era dentro un ciclo)
alter table public.mkt_conversazioni enable row level security;
alter table public.mkt_messaggi enable row level security;
alter table public.mkt_azioni enable row level security;
alter table public.mkt_bocciati enable row level security;
alter table public.mkt_esperienza enable row level security;
