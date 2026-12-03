-- Nocanty — meno email, ultima email a chi non ha dato il consenso, contatti delle guide per l'IA,
-- visite da Telegram, contenuti approvati dopo l'orario spostati al prossimo orario libero (22 novembre 2026)

-- ── 1. Meno email: niente più un'email per ogni articolo. La domenica alle 18 un solo riepilogo degli articoli
--       della settimana, e solo se in settimana non è partita la newsletter (che li contiene già).
update public.email_automatiche set
  titolo = 'Riepilogo articoli della settimana',
  quando = 'La domenica alle 18, a chi riceve la newsletter, solo se in settimana non è partita la newsletter',
  variabili = array['nome']::text[],
  testi_suggeriti = '{"it": {"oggetto": "Gli articoli di questa settimana", "testo": "Ciao {nome},\n\necco cosa è uscito questa settimana su Nocanty. Scegli quello che ti serve, con calma.\n\nOlga", "pulsante": "Vai al blog"},
    "en": {"oggetto": "This week''s articles", "testo": "Hi {nome},\n\nhere is what came out this week on Nocanty. Pick the one you need, at your own pace.\n\nOlga", "pulsante": "Go to the blog"},
    "fr": {"oggetto": "Les articles de la semaine", "testo": "Bonjour {nome},\n\nvoici ce qui est paru cette semaine sur Nocanty. Choisis celui dont tu as besoin, tranquillement.\n\nOlga", "pulsante": "Aller au blog"},
    "ru": {"oggetto": "Статьи этой недели", "testo": "Привет, {nome}!\n\nВот что вышло на этой неделе в Nocanty. Выбери то, что нужно, без спешки.\n\nОльга", "pulsante": "Перейти в блог"}}'::jsonb
where evento = 'nuovo_articolo';

-- ── 2. Chi ha chiesto una guida senza spuntare la newsletter: dopo 3 giorni riceve l'ultima email (poi più nulla)
update public.email_automatiche set titolo = 'Invito a iscriversi (dopo una guida, con consenso)',
  quando = '3 giorni dopo la prima guida, a chi ha spuntato la newsletter e non si è ancora iscritta'
where evento = 'guida_invito_iscrizione';
insert into public.email_automatiche (evento, attiva, gruppo, ordine, titolo, quando, variabili, testi_suggeriti) values
 ('guida_ultima_email', true, 'contatti', 32, 'Ultima email (dopo una guida, senza consenso)', '3 giorni dopo la prima guida, a chi NON ha spuntato la newsletter: è l''ultima, poi non riceve più nulla', array['nome']::text[],
  '{"it": {"oggetto": "{nome}, questa è la nostra ultima email", "testo": "Ciao {nome},\n\nqualche giorno fa hai scaricato una delle mie guide. Non hai chiesto la newsletter, quindi questa è l''ultima email che ricevi da noi: non te ne manderemo altre.\n\nSe un giorno ti servirà, su Nocanty ti aspettano tutte le 7 guide, 10 strumenti pratici, uno spazio sicuro per i tuoi documenti e professionisti verificati. L''iscrizione è gratuita.\n\nTi auguro il meglio.\nOlga", "pulsante": "Iscriviti gratis"},
    "en": {"oggetto": "{nome}, this is our last email", "testo": "Hi {nome},\n\na few days ago you downloaded one of my guides. You didn''t ask for the newsletter, so this is the last email you''ll receive from us: we won''t send any more.\n\nIf you ever need it, Nocanty has all 7 guides, 10 practical tools, a safe place for your documents and verified professionals waiting for you. Signing up is free.\n\nI wish you all the best.\nOlga", "pulsante": "Sign up for free"},
    "fr": {"oggetto": "{nome}, voici notre dernier email", "testo": "Bonjour {nome},\n\nil y a quelques jours, tu as téléchargé un de mes guides. Tu n''as pas demandé la newsletter : c''est donc le dernier email que tu reçois de notre part, nous ne t''en enverrons plus.\n\nSi un jour tu en as besoin, Nocanty t''attend avec les 7 guides, 10 outils pratiques, un espace sûr pour tes documents et des professionnels vérifiés. L''inscription est gratuite.\n\nJe te souhaite le meilleur.\nOlga", "pulsante": "Je m''inscris gratuitement"},
    "ru": {"oggetto": "{nome}, это наше последнее письмо", "testo": "Привет, {nome}!\n\nНесколько дней назад ты скачала одно из моих руководств. Рассылку ты не выбрала, поэтому это последнее письмо от нас: больше мы писать не будем.\n\nЕсли когда-нибудь понадобится, в Nocanty тебя ждут все 7 руководств, 10 практических инструментов, надёжное место для документов и проверенные специалисты. Регистрация бесплатная.\n\nЖелаю тебе всего самого хорошего.\nОльга", "pulsante": "Зарегистрироваться бесплатно"}}'::jsonb)
on conflict (evento) do update set gruppo = excluded.gruppo, ordine = excluded.ordine, titolo = excluded.titolo,
  quando = excluded.quando, variabili = excluded.variabili, testi_suggeriti = excluded.testi_suggeriti;

-- ── 3. L'IA vede anche le email lasciate per le guide (contatti) e le guide richieste, settimana per settimana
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

-- ── 4. Il contatore delle visite riconosce anche Telegram
create or replace function public.registra_visita(p_pagina text, p_fonte text) returns void
language plpgsql security definer set search_path = public as $$
declare v_pagina text := left(split_part(coalesce(p_pagina, '/'), '?', 1), 200);
        v_fonte text := lower(left(coalesce(p_fonte, 'diretto'), 30));
begin
  if v_pagina !~ '^/' or v_pagina ~ '^/(dashboard|admin|login|password|reset)' then return; end if;
  if v_fonte not in ('google', 'instagram', 'facebook', 'tiktok', 'linkedin', 'youtube', 'whatsapp', 'telegram', 'diretto') then v_fonte := 'altro'; end if;
  insert into public.visite_pagine (giorno, pagina, fonte, visite)
  values ((now() at time zone 'Europe/Zurich')::date, v_pagina, v_fonte, 1)
  on conflict (giorno, pagina, fonte) do update set visite = visite_pagine.visite + 1;
end $$;

-- ── 5. Approvato dopo l'orario previsto → esce al prossimo orario libero del calendario (non subito)
-- Prossimo orario del calendario per il canale (blog, newsletter, facebook, instagram, tiktok, linkedin, telegram);
-- se il calendario non ha orari per quel canale: il giorno dopo, alla stessa ora prevista in origine.
create or replace function public.df_prossimo_orario(p_canale text, p_previsto timestamptz) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare v_piano jsonb; v_oggi date := (now() at time zone 'Europe/Zurich')::date; d int; v_giorno date; h text; v_ts timestamptz;
begin
  begin select valore::jsonb into v_piano from public.impostazioni_sito where chiave = 'piano_settimana'; exception when others then v_piano := null; end;
  if v_piano ? p_canale then
    for d in 0..13 loop
      v_giorno := v_oggi + d;
      for h in select jsonb_array_elements_text(coalesce(v_piano -> p_canale -> extract(isodow from v_giorno)::int::text, '[]'::jsonb)) order by 1 loop
        v_ts := (v_giorno + h::time) at time zone 'Europe/Zurich';
        if v_ts > now() + interval '10 minutes' then return v_ts; end if;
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
    new.programmato_il := public.df_prossimo_orario('blog', old.programmato_il);
  elsif tg_table_name = 'post_social' and new.stato = 'programmato' and new.programmato_il is not null and new.programmato_il <= now() then
    new.programmato_il := public.df_prossimo_orario(new.canale, old.programmato_il);
  elsif tg_table_name = 'campagne_email' and new.stato = 'programmata' and new.programmata_il is not null and new.programmata_il <= now() then
    new.programmata_il := public.df_prossimo_orario('newsletter', old.programmata_il);
  elsif tg_table_name = 'post_gruppi' and new.stato = 'da_pubblicare' and new.dal <= now() then
    select case when collegato then 'telegram' end into v_canale from public.gruppi_community where id = new.gruppo_id;
    if v_canale is not null then new.dal := public.df_prossimo_orario('telegram', old.dal); end if;  -- i gruppi a mano restano «pronti da pubblicare»
  end if;
  return new;
end $$;
drop trigger if exists df_orario_approvazione on public.articoli_blog;
create trigger df_orario_approvazione before update of stato on public.articoli_blog for each row execute function public.df_orario_approvazione();
drop trigger if exists df_orario_approvazione on public.post_social;
create trigger df_orario_approvazione before update of stato on public.post_social for each row execute function public.df_orario_approvazione();
drop trigger if exists df_orario_approvazione on public.campagne_email;
create trigger df_orario_approvazione before update of stato on public.campagne_email for each row execute function public.df_orario_approvazione();
drop trigger if exists df_orario_approvazione on public.post_gruppi;
create trigger df_orario_approvazione before update of stato on public.post_gruppi for each row execute function public.df_orario_approvazione();

-- ── 6. Le cose fatte spariscono anche dalla campanella ──
-- Gli avvisi «da fare» si segnano come letti da soli quando la cosa è fatta: articolo o newsletter approvati o scartati,
-- messaggio di assistenza non più aperto, candidatura verificata o rifiutata. Gli avvisi informativi (acquisti, pagamenti) restano.
create or replace function public.df_notifiche_risolte() returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.notifiche_utente n set letta = true
   where not n.letta and n.tipo = 'bozza_da_approvare' and n.link like '/dashboard/admin/blog/%'
     and not exists (select 1 from public.articoli_blog a where n.link = '/dashboard/admin/blog/' || a.id and a.stato = 'da_approvare');
  update public.notifiche_utente n set letta = true
   where not n.letta and n.tipo = 'newsletter_da_approvare' and n.link like '/dashboard/admin/marketing/email/%'
     and not exists (select 1 from public.campagne_email c where n.link = '/dashboard/admin/marketing/email/' || c.id and c.stato = 'da_approvare');
  update public.notifiche_utente n set letta = true
   where not n.letta and n.tipo = 'ticket_nuovo' and n.link like '/dashboard/admin/assistenza/%'
     and not exists (select 1 from public.tickets t where n.link = '/dashboard/admin/assistenza/' || t.id and t.stato = 'aperto');
  update public.notifiche_utente n set letta = true
   where not n.letta and n.tipo = 'candidatura_nuova'
     and not exists (select 1 from public.professionisti p where p.stato_verifica = 'in_attesa' and public.df_nome(p.profile_id) = n.dati ->> 'con');
exception when others then null;   -- non deve mai bloccare un salvataggio
end $$;
revoke all on function public.df_notifiche_risolte() from public, anon, authenticated;

create or replace function public.df_trg_notifiche_risolte() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.df_notifiche_risolte(); return null; end $$;
drop trigger if exists df_notifiche_risolte on public.articoli_blog;
create trigger df_notifiche_risolte after update or delete on public.articoli_blog for each statement execute function public.df_trg_notifiche_risolte();
drop trigger if exists df_notifiche_risolte on public.campagne_email;
create trigger df_notifiche_risolte after update or delete on public.campagne_email for each statement execute function public.df_trg_notifiche_risolte();
drop trigger if exists df_notifiche_risolte on public.tickets;
create trigger df_notifiche_risolte after update or delete on public.tickets for each statement execute function public.df_trg_notifiche_risolte();
drop trigger if exists df_notifiche_risolte on public.professionisti;
create trigger df_notifiche_risolte after update or delete on public.professionisti for each statement execute function public.df_trg_notifiche_risolte();

-- Pulizia subito: gli avvisi di cose già fatte spariscono adesso
select public.df_notifiche_risolte();

-- ── 7. Tre tipi di avvisi in alto nelle pagine admin ──
--   da_fare  (campanella): le cose da fare adesso; spariscono da sole quando sono fatte
--   urgenti  (triangolo giallo + striscia in cima): da fare vicino alla scadenza, oppure un pezzo del marketing fermo
--   novita   (obiettivo verde): le cose belle degli ultimi 30 giorni (iscritte, professionisti, newsletter, guide, pagamenti, traguardi)
create or replace function public.admin_avvisi() returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare fare jsonb := '[]'; urg jsonb := '[]'; nov jsonb := '[]'; n int; v_tot int; soglia int; r record;
begin
  if not public.df_is_staff() then return jsonb_build_object('da_fare', fare, 'urgenti', urg, 'novita', nov); end if;

  -- Contenuti da approvare: urgenti se escono entro 3 ore (o l'ora è già passata)
  begin
    for r in
      select 'articolo' t, min(programmato_il) q, count(distinct coalesce(gruppo_id, id)) c from public.articoli_blog where stato = 'da_approvare'
      union all select 'post', min(programmato_il), count(*) from public.post_social where stato = 'da_approvare'
      union all select 'newsletter', min(programmata_il), count(*) from public.campagne_email where stato = 'da_approvare'
      union all select 'gruppi', min(dal), count(*) from public.post_gruppi where stato = 'da_approvare'
    loop
      if r.c > 0 then
        if r.q is not null and r.q < now() + interval '3 hours' then
          urg := urg || jsonb_build_object('tipo', 'approva', 'testo', r.c || ' ' || case r.t when 'articolo' then case when r.c = 1 then 'articolo' else 'articoli' end when 'post' then 'post social' when 'newsletter' then 'newsletter' else 'post per i gruppi' end
                 || ' da approvare: il primo esce ' || case when r.q < now() then 'adesso (orario passato)' else 'entro 3 ore' end, 'link', '/dashboard/admin/marketing/in-attesa', 'quando', r.q);
        else
          fare := fare || jsonb_build_object('tipo', 'approva', 'testo', r.c || ' ' || case r.t when 'articolo' then case when r.c = 1 then 'articolo' else 'articoli' end when 'post' then 'post social' when 'newsletter' then 'newsletter' else 'post per i gruppi' end || ' da approvare', 'link', '/dashboard/admin/marketing/in-attesa', 'quando', r.q);
        end if;
      end if;
    end loop;
  exception when others then null; end;

  -- Assistenza: messaggi aperti (urgenti dopo 24 ore senza risposta)
  begin
    for r in select id, titolo, created_at from public.tickets where stato = 'aperto' order by created_at loop
      if r.created_at < now() - interval '24 hours' then
        urg := urg || jsonb_build_object('tipo', 'assistenza', 'testo', 'Senza risposta da più di 24 ore: «' || left(coalesce(r.titolo, 'messaggio'), 60) || '»', 'link', '/dashboard/admin/assistenza/' || r.id, 'quando', r.created_at);
      else
        fare := fare || jsonb_build_object('tipo', 'assistenza', 'testo', 'Rispondere a «' || left(coalesce(r.titolo, 'messaggio'), 60) || '»', 'link', '/dashboard/admin/assistenza/' || r.id, 'quando', r.created_at);
      end if;
    end loop;
  exception when others then null; end;

  -- Candidature dei professionisti da verificare (urgenti dopo 48 ore)
  begin
    for r in select p.id, public.df_nome(p.profile_id) nome, pr.created_at from public.professionisti p join public.profiles pr on pr.id = p.profile_id where p.stato_verifica = 'in_attesa' loop
      if r.created_at < now() - interval '48 hours' then
        urg := urg || jsonb_build_object('tipo', 'candidatura', 'testo', 'Candidatura ferma da più di 48 ore: ' || coalesce(r.nome, 'professionista'), 'link', '/dashboard/admin/professionisti/' || r.id, 'quando', r.created_at);
      else
        fare := fare || jsonb_build_object('tipo', 'candidatura', 'testo', 'Verificare la candidatura di ' || coalesce(r.nome, 'un professionista'), 'link', '/dashboard/admin/professionisti/' || r.id, 'quando', r.created_at);
      end if;
    end loop;
  exception when others then null; end;

  -- Gruppi: post da pubblicare a mano e gruppi trovati dall'IA
  begin
    select count(*) into n from public.post_gruppi p join public.gruppi_community g on g.id = p.gruppo_id where p.stato = 'da_pubblicare' and p.dal <= now() and not g.collegato;
    if n > 0 then fare := fare || jsonb_build_object('tipo', 'gruppi', 'testo', n || ' post da pubblicare nei gruppi', 'link', '/dashboard/admin/marketing/gruppi', 'quando', now()); end if;
    select count(*) into n from public.gruppi_community where stato = 'proposto';
    if n > 0 then fare := fare || jsonb_build_object('tipo', 'gruppi', 'testo', n || ' gruppi trovati dall''IA da valutare', 'link', '/dashboard/admin/marketing/gruppi', 'quando', now()); end if;
  exception when others then null; end;

  -- Pezzi del marketing fermi
  begin
    select count(*) into n from public.articoli_blog where stato = 'programmato' and programmato_il < now() - interval '20 minutes';
    select n + count(*) into n from public.campagne_email where stato = 'programmata' and programmata_il < now() - interval '20 minutes';
    if n > 0 then urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', 'Il giro automatico è fermo: ' || n || ' contenuti dovevano già uscire', 'link', '/dashboard/admin/marketing/console', 'quando', now()); end if;
    select count(*) into n from public.richieste_guide where not email_inviata and created_at < now() - interval '30 minutes';
    if n > 0 then urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', n || ' guide richieste non sono state inviate', 'link', '/dashboard/admin/marketing/console', 'quando', now()); end if;
    for r in select canale from public.canali_social where collegato and ultimo_errore is not null loop
      urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', 'Il collegamento con ' || initcap(r.canale) || ' dà errore', 'link', '/dashboard/admin/marketing/canali', 'quando', now());
    end loop;
    for r in select nome from public.gruppi_community where collegato and ultimo_errore is not null loop
      urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', 'Telegram: il gruppo «' || left(r.nome, 50) || '» dà errore', 'link', '/dashboard/admin/marketing/collegamenti', 'quando', now());
    end loop;
    select count(*) into n from public.post_social where stato = 'errore' and created_at > now() - interval '7 days';
    if n > 0 then urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', n || ' post social non sono usciti', 'link', '/dashboard/admin/marketing/social', 'quando', now()); end if;
  exception when others then null; end;

  -- Novità: le cose belle degli ultimi 30 giorni
  begin
    select coalesce(jsonb_agg(x order by (x->>'quando') desc), '[]') into nov from (
      select jsonb_build_object('tipo', 'iscritta', 'testo', 'Nuova iscritta: ' || coalesce(nullif(trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')), ''), 'senza nome'), 'link', '/dashboard/admin/clienti/' || id, 'quando', created_at) x
        from public.profiles where role in ('cliente', 'utente') and created_at > now() - interval '30 days'
      union all
      select jsonb_build_object('tipo', 'professionista', 'testo', 'Nuovo professionista: ' || coalesce(public.df_nome(p.profile_id), ''), 'link', '/dashboard/admin/professionisti/' || p.id, 'quando', pr.created_at)
        from public.professionisti p join public.profiles pr on pr.id = p.profile_id where pr.created_at > now() - interval '30 days'
      union all
      select jsonb_build_object('tipo', 'newsletter', 'testo', 'Nuova iscritta alla newsletter: ' || coalesce(nullif(trim(coalesce(nome, '')), ''), email), 'link', '/dashboard/admin/newsletter', 'quando', newsletter_consenso_il)
        from public.profiles where newsletter and newsletter_consenso_il > now() - interval '30 days' and newsletter_consenso_il > created_at + interval '1 minute'
      union all
      select jsonb_build_object('tipo', 'guida', 'testo', case when newsletter then 'Email da una guida, con newsletter: ' else 'Email da una guida: ' end || coalesce(nullif(nome, ''), email), 'link', '/dashboard/admin/newsletter', 'quando', created_at)
        from public.contatti_email where created_at > now() - interval '30 days'
      union all
      select jsonb_build_object('tipo', 'pagamento', 'testo', case when tipo = 'abbonamento_pagato' then 'Abbonamento pagato da ' || coalesce(dati->>'con', '') || coalesce(' · € ' || (dati->>'importo'), '') else 'Nuovo acquisto di ' || coalesce(dati->>'con', '') || coalesce(': ' || (dati->>'prodotto'), '') end, 'link', coalesce(link, '/dashboard/admin/vendite'), 'quando', created_at)
        from public.notifiche_utente where profile_id = auth.uid() and tipo in ('acquisto_nuovo', 'abbonamento_pagato') and created_at > now() - interval '30 days'
    ) s;
  exception when others then null; end;

  -- Traguardi: soglie di iscritte superate negli ultimi 30 giorni e record di visite dell'ultima settimana
  begin
    select count(*) into v_tot from public.profiles where role in ('cliente', 'utente');
    foreach soglia in array array[10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000] loop
      select count(*) into n from public.profiles where role in ('cliente', 'utente') and created_at <= now() - interval '30 days';
      if v_tot >= soglia and n < soglia then
        nov := jsonb_build_array(jsonb_build_object('tipo', 'traguardo', 'testo', 'Traguardo: ' || soglia || ' iscritte!', 'link', '/dashboard/admin/clienti', 'quando', now())) || nov;
      end if;
    end loop;
    select sum(visite) into n from public.visite_pagine where giorno >= (date_trunc('week', now() at time zone 'Europe/Zurich') - interval '7 days')::date and giorno < date_trunc('week', now() at time zone 'Europe/Zurich')::date;
    if n > 0 and n > coalesce((select max(s) from (select sum(visite) s from public.visite_pagine
         where giorno < (date_trunc('week', now() at time zone 'Europe/Zurich') - interval '7 days')::date group by date_trunc('week', giorno)) w), 0) then
      nov := jsonb_build_array(jsonb_build_object('tipo', 'traguardo', 'testo', 'Record di visite: ' || n || ' la settimana scorsa', 'link', '/dashboard/admin/marketing', 'quando', date_trunc('week', now()))) || nov;
    end if;
  exception when others then null; end;

  return jsonb_build_object('da_fare', fare, 'urgenti', urg, 'novita', coalesce(nov, '[]'::jsonb));
end $f$;
grant execute on function public.admin_avvisi() to authenticated;

-- Nocanty — il "dopo" e un minimo di sicurezza (22 novembre 2026)
--  1. Da dove arriva chi paga (per l'IA e per Marketing → Chi paga)
--  2. Recupero di chi si ferma a metà (serie con consenso, una sola "ultima email" senza consenso)
--  3. Recensioni dopo la consulenza, approvate da Marketing → Recensioni (poi anche su Google)
--  4. Passaparola: link personale, sconto all'amica e a chi l'ha invitata (in futuro anche eventi e viaggi)
--  5. Eventi riservati alle iscritte: chi vuole essere avvisata; nelle email un riquadro sugli eventi
--  6. Limiti anti-abuso sui moduli pubblici

-- ── Colonne nuove ──
alter table public.profiles
  add column if not exists recupero_passo     int not null default 0,       -- 0 nulla, 1-2 serie con consenso, 9 finito
  add column if not exists checkout_visto_il  timestamptz,                  -- ha aperto la pagina della consulenza
  add column if not exists ripensaci_il       timestamptz,
  add column if not exists invitata_da        uuid references public.profiles(id) on delete set null,
  add column if not exists codice_invito      text;
update public.profiles set codice_invito = upper(substr(md5(id::text || random()::text), 1, 8)) where codice_invito is null;
alter table public.profiles alter column codice_invito set default upper(substr(md5(gen_random_uuid()::text), 1, 8));
create unique index if not exists profiles_codice_invito on public.profiles (codice_invito);

alter table public.acquisti     add column if not exists promemoria_prenota_il timestamptz;
alter table public.appuntamenti add column if not exists recensione_chiesta_il timestamptz;
alter table public.profiles
  add column if not exists eventi_avvisami boolean not null default false,   -- eventi riservati alle iscritte: vuole essere avvisata
  add column if not exists eventi_citta    text,
  add column if not exists eventi_il       timestamptz;

-- ── Recensioni ──
create table if not exists public.recensioni (
  id             uuid primary key default gen_random_uuid(),
  profile_id     uuid not null references public.profiles(id) on delete cascade,
  appuntamento_id uuid references public.appuntamenti(id) on delete set null,
  voto           int not null check (voto between 1 and 5),
  testo          text,
  firma          text,                                  -- come vuole comparire: «Lucia, Milano» o «Anonima»
  pubblicabile   boolean not null default false,        -- consenso a pubblicarla sul sito
  lingua         text not null default 'it',
  stato          text not null default 'in_attesa' check (stato in ('in_attesa', 'pubblicata', 'privata', 'rifiutata')),
  risorsa_id     uuid references public.risorse(id) on delete set null,
  created_at     timestamptz not null default now()
);
alter table public.recensioni enable row level security;
create policy recensioni_mie on public.recensioni for select to authenticated using (profile_id = auth.uid());
create policy recensioni_marketing on public.recensioni for all to authenticated
  using (public.df_ha_permesso('marketing')) with check (public.df_ha_permesso('marketing'));

-- ── Premi del passaparola (oggi sconti; in futuro anche eventi e viaggi) ──
create table if not exists public.premi (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references public.profiles(id) on delete cascade,
  tipo         text not null default 'sconto',           -- sconto | evento | viaggio
  percentuale  int check (percentuale between 1 and 100),
  descrizione  text,
  motivo       text not null,                            -- invito_ricevuto | amica_ha_acquistato
  amica_id     uuid references public.profiles(id) on delete set null,
  usato_il     timestamptz,
  acquisto_id  uuid,
  scade_il     timestamptz default now() + interval '12 months',
  created_at   timestamptz not null default now()
);
alter table public.premi enable row level security;
create policy premi_miei on public.premi for select to authenticated using (profile_id = auth.uid() or public.df_ha_permesso('marketing'));

insert into public.impostazioni_sito (chiave, valore) values
  ('passaparola_sconto_amica', '10'), ('passaparola_sconto_invitante', '10'), ('google_recensioni_url', '')
on conflict (chiave) do nothing;

create or replace function public.df_impostazione_int(p text, p_def int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(regexp_replace((select valore from public.impostazioni_sito where chiave = p), '[^0-9]', '', 'g'), '')::int, p_def)
$$;

-- Chi arriva con un link d'invito: si segna chi l'ha invitata e riceve subito il suo sconto
create or replace function public.df_invito_alla_iscrizione() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_codice text; v_chi uuid; p int;
begin
  begin
    select upper(trim(raw_user_meta_data ->> 'invito')) into v_codice from auth.users where id = new.id;
    if coalesce(v_codice, '') = '' then return new; end if;
    select id into v_chi from public.profiles where codice_invito = v_codice and id <> new.id;
    if v_chi is null then return new; end if;
    update public.profiles set invitata_da = v_chi where id = new.id and invitata_da is null;
    p := public.df_impostazione_int('passaparola_sconto_amica', 10);
    if p > 0 then insert into public.premi (profile_id, percentuale, motivo, amica_id, descrizione) values (new.id, p, 'invito_ricevuto', v_chi, 'Sconto di benvenuto'); end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_invito_alla_iscrizione on public.profiles;
create trigger df_invito_alla_iscrizione after insert on public.profiles for each row execute function public.df_invito_alla_iscrizione();

-- Primo acquisto pagato dell'amica: premio a chi l'ha invitata (con notifica ed email)
create or replace function public.df_premio_invito() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_chi uuid; p int;
begin
  begin
    if new.stato <> 'pagato' or (tg_op = 'UPDATE' and old.stato = 'pagato') then return new; end if;
    select invitata_da into v_chi from public.profiles where id = new.cliente_id;
    if v_chi is null then return new; end if;
    if exists (select 1 from public.acquisti where cliente_id = new.cliente_id and stato = 'pagato' and id <> new.id) then return new; end if;
    if exists (select 1 from public.premi where profile_id = v_chi and amica_id = new.cliente_id and motivo = 'amica_ha_acquistato') then return new; end if;
    p := public.df_impostazione_int('passaparola_sconto_invitante', 10);
    if p <= 0 then return new; end if;
    insert into public.premi (profile_id, percentuale, motivo, amica_id, descrizione) values (v_chi, p, 'amica_ha_acquistato', new.cliente_id, 'Grazie per il passaparola');
    perform public.df_notifica(v_chi, 'premio_invito', jsonb_build_object('con', coalesce(nullif((select nome from public.profiles where id = new.cliente_id), ''), 'la tua amica'), 'sconto', p || '%'), '/dashboard/cliente/invita');
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists df_premio_invito on public.acquisti;
create trigger df_premio_invito after insert or update of stato on public.acquisti for each row execute function public.df_premio_invito();

-- Il mio passaparola: link, percentuali e premi
create or replace function public.mio_passaparola() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'codice', (select codice_invito from public.profiles where id = auth.uid()),
    'sconto_amica', public.df_impostazione_int('passaparola_sconto_amica', 10),
    'sconto_invitante', public.df_impostazione_int('passaparola_sconto_invitante', 10),
    'invitate', (select count(*) from public.profiles where invitata_da = auth.uid()),
    'premi', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'tipo', tipo, 'percentuale', percentuale, 'descrizione', descrizione, 'motivo', motivo,
                'usato_il', usato_il, 'scade_il', scade_il, 'created_at', created_at) order by created_at desc) from public.premi where profile_id = auth.uid()), '[]'::jsonb))
$$;
grant execute on function public.mio_passaparola() to authenticated;

-- Lo sconto migliore ancora da usare, e il suo utilizzo all'acquisto
create or replace function public.mio_sconto() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(x) from (select id, percentuale, motivo from public.premi
    where profile_id = auth.uid() and tipo = 'sconto' and usato_il is null and (scade_il is null or scade_il > now())
    order by percentuale desc, created_at limit 1) x
$$;
grant execute on function public.mio_sconto() to authenticated;
create or replace function public.usa_sconto(p_premio uuid, p_acquisto uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.premi set usato_il = now(), acquisto_id = p_acquisto
   where id = p_premio and profile_id = auth.uid() and usato_il is null
     and exists (select 1 from public.acquisti where id = p_acquisto and cliente_id = auth.uid());
  return found;
end $$;
grant execute on function public.usa_sconto(uuid, uuid) to authenticated;

-- Ha aperto la pagina della consulenza (serve al recupero di chi non prenota)
create or replace function public.segna_checkout() returns void
language sql security definer set search_path = public as $$
  update public.profiles set checkout_visto_il = now() where id = auth.uid()
$$;
grant execute on function public.segna_checkout() to authenticated;

-- ── Recensioni: invio, approvazione ──
create or replace function public.invia_recensione(p_appuntamento uuid, p_voto int, p_testo text, p_pubblicabile boolean, p_firma text, p_lingua text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if p_voto not between 1 and 5 then raise exception 'voto non valido'; end if;
  if (select count(*) from public.recensioni where profile_id = auth.uid() and created_at > now() - interval '1 day') >= 3 then raise exception 'troppe recensioni'; end if;
  insert into public.recensioni (profile_id, appuntamento_id, voto, testo, firma, pubblicabile, lingua)
  values (auth.uid(),
          (select id from public.appuntamenti where id = p_appuntamento and cliente_id = auth.uid()),
          p_voto, nullif(left(trim(coalesce(p_testo, '')), 2000), ''), nullif(left(trim(coalesce(p_firma, '')), 60), ''),
          coalesce(p_pubblicabile, false), case when p_lingua in ('it', 'en') then p_lingua else 'it' end)
  returning id into v_id;
  perform public.df_notifica_admin('recensione_nuova', jsonb_build_object('con', public.df_nome(auth.uid()), 'voto', p_voto::text), '/dashboard/admin/marketing/recensioni');
  return jsonb_build_object('ok', true, 'google', case when p_voto >= 4 then nullif((select valore from public.impostazioni_sito where chiave = 'google_recensioni_url'), '') end);
end $$;
grant execute on function public.invia_recensione(uuid, int, text, boolean, text, text) to authenticated;

-- Pubblica sul sito: diventa una testimonianza (Home e Risorse → Testimonianze)
create or replace function public.pubblica_recensione(p_id uuid, p_titolo text, p_testo text, p_firma text) returns uuid
language plpgsql security definer set search_path = public as $$
declare r public.recensioni; v_risorsa uuid;
begin
  if not public.df_ha_permesso('marketing') then raise exception 'non autorizzato'; end if;
  select * into r from public.recensioni where id = p_id;
  if r.id is null or not r.pubblicabile then raise exception 'senza consenso non si può pubblicare'; end if;
  insert into public.risorse (tipo, lingua, titolo, autore, testo, consenso, pubblicato)
  values ('testimonianza', r.lingua, coalesce(nullif(trim(p_titolo), ''), repeat('★', r.voto)), coalesce(nullif(trim(p_firma), ''), r.firma, 'Testimonianza anonima'),
          coalesce(nullif(trim(p_testo), ''), r.testo), true, true)
  returning id into v_risorsa;
  update public.recensioni set stato = 'pubblicata', risorsa_id = v_risorsa where id = p_id;
  return v_risorsa;
end $$;
grant execute on function public.pubblica_recensione(uuid, text, text, text) to authenticated;

-- ── Eventi (riservati alle iscritte): «avvisami quando c'è un evento» ──
create or replace function public.avvisami_eventi(p_attivo boolean, p_citta text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  update public.profiles set eventi_avvisami = coalesce(p_attivo, true), eventi_citta = nullif(left(trim(coalesce(p_citta, '')), 60), ''),
         eventi_il = case when coalesce(p_attivo, true) then now() else eventi_il end
   where id = auth.uid();
  return true;
end $$;
grant execute on function public.avvisami_eventi(boolean, text) to authenticated;
insert into public.impostazioni_sito (chiave, valore) values ('eventi_in_email', 'si') on conflict (chiave) do nothing;

-- Limite anche sulle guide: non più di 30 richieste al minuto da tutto il sito (blocca i robot che martellano)
create or replace function public.df_limite_guide() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.richieste_guide where created_at > now() - interval '1 minute') > 30 then raise exception 'troppe richieste'; end if;
  return new;
end $$;
drop trigger if exists df_limite_guide on public.richieste_guide;
create trigger df_limite_guide before insert on public.richieste_guide for each row execute function public.df_limite_guide();

-- ── Chi paga: da dove arriva (fonte e pagina del primo contatto) ──
create or replace function public.marketing_chi_paga(p_giorni int default 90) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare dal timestamptz := now() - make_interval(days => greatest(coalesce(p_giorni, 90), 1)); ris jsonb;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' and not public.df_ha_permesso('marketing') then return '{}'::jsonb; end if;
  with iscritte as (
    select p.id, coalesce(o.fonte, 'diretto') fonte, coalesce(o.pagina, '/') pagina, p.created_at
      from public.profiles p left join public.iscrizioni_origine o on o.profile_id = p.id
     where p.role in ('cliente', 'utente') and p.created_at >= dal
  ), paganti as (
    select a.cliente_id id, sum(coalesce(pg.importo, 0)) incasso, count(*) acquisti
      from public.acquisti a left join public.pagamenti pg on pg.id = a.pagamento_id
     where a.stato = 'pagato' group by a.cliente_id
  ), base as (
    select i.*, coalesce(pa.incasso, 0) incasso, pa.id is not null pagante from iscritte i left join paganti pa on pa.id = i.id
  ), prof as (
    select coalesce(o.fonte, 'diretto') fonte, count(*) iscritti, count(*) filter (where pr.abbonamento_stato in ('attivo', 'attiva', 'pagato')) abbonati
      from public.professionisti pr join public.profiles p on p.id = pr.profile_id left join public.iscrizioni_origine o on o.profile_id = pr.profile_id
     where p.created_at >= dal group by 1
  )
  select jsonb_build_object(
    'giorni', p_giorni,
    'totale', (select jsonb_build_object('iscritte', count(*), 'paganti', count(*) filter (where pagante), 'incasso', sum(incasso)) from base),
    'per_fonte', coalesce((select jsonb_agg(x order by (x->>'incasso')::numeric desc, (x->>'iscritte')::int desc) from (
        select jsonb_build_object('fonte', fonte, 'iscritte', count(*), 'paganti', count(*) filter (where pagante), 'incasso', sum(incasso)) x from base group by fonte) s), '[]'::jsonb),
    'per_pagina', coalesce((select jsonb_agg(x order by (x->>'paganti')::int desc, (x->>'iscritte')::int desc) from (
        select jsonb_build_object('pagina', pagina, 'iscritte', count(*), 'paganti', count(*) filter (where pagante), 'incasso', sum(incasso)) x from base group by pagina order by count(*) filter (where pagante) desc, count(*) desc limit 15) s), '[]'::jsonb),
    'professionisti', coalesce((select jsonb_agg(jsonb_build_object('fonte', fonte, 'iscritti', iscritti, 'abbonati', abbonati) order by abbonati desc, iscritti desc) from prof), '[]'::jsonb),
    'passaparola', jsonb_build_object('invitate', (select count(*) from public.profiles where invitata_da is not null and created_at >= dal),
                                      'paganti', (select count(*) from base b join public.profiles p on p.id = b.id where p.invitata_da is not null and b.pagante))
  ) into ris;
  return ris;
end $$;
grant execute on function public.marketing_chi_paga(int) to authenticated;

-- ── Le email nuove (modificabili da Marketing → Email automatiche, gruppo «Dopo l'iscrizione») ──
insert into public.email_automatiche (evento, attiva, gruppo, ordine, titolo, quando, variabili, testi_suggeriti) values
 ('recupero_1', true, 'dopo', 61, 'Recupero 1: come ti trovi?', '2 giorni dopo l''iscrizione, se non ha ancora acquistato nulla e ha accettato la newsletter', array['nome']::text[], $j${
  "it": {"oggetto": "{nome}, come ti trovi?", "testo": "Ciao {nome},\n\nqualche giorno fa ti sei iscritta a Nocanty e volevo sapere come stai.\n\nNella tua area trovi le guide, gli strumenti da usare giorno per giorno, uno spazio sicuro per i documenti e i professionisti verificati. Se non sai da dove cominciare, parti dalla guida sui documenti: è il primo passo che consiglio a tutte.\n\nE se hai una domanda, rispondi pure a questa email: la leggo io.\n\nOlga", "pulsante": "Entra nella tua area"},
  "en": {"oggetto": "{nome}, how are you getting on?", "testo": "Hi {nome},\n\na few days ago you joined Nocanty and I wanted to know how you are.\n\nIn your area you'll find the guides, tools to use day by day, a safe place for your documents and verified professionals. If you don't know where to start, begin with the guide on documents: it's the first step I recommend to everyone.\n\nAnd if you have a question, just reply to this email: I read it myself.\n\nOlga", "pulsante": "Go to your area"},
  "fr": {"oggetto": "{nome}, comment ça se passe ?", "testo": "Bonjour {nome},\n\nil y a quelques jours tu t'es inscrite à Nocanty et je voulais savoir comment tu vas.\n\nDans ton espace, tu trouves les guides, des outils à utiliser jour après jour, un endroit sûr pour tes documents et des professionnels vérifiés. Si tu ne sais pas par où commencer, commence par le guide sur les documents : c'est le premier pas que je conseille à toutes.\n\nEt si tu as une question, réponds simplement à cet email : je le lis moi-même.\n\nOlga", "pulsante": "Accéder à mon espace"},
  "ru": {"oggetto": "{nome}, как у тебя дела?", "testo": "Привет, {nome}!\n\nНесколько дней назад ты зарегистрировалась в Nocanty, и мне хотелось узнать, как ты.\n\nВ кабинете есть руководства, инструменты на каждый день, надёжное место для документов и проверенные специалисты. Если не знаешь, с чего начать, начни с руководства о документах — это первый шаг, который я советую всем.\n\nА если есть вопрос, просто ответь на это письмо: я читаю его сама.\n\nОльга", "pulsante": "Войти в кабинет"}}$j$::jsonb),
 ('recupero_2', true, 'dopo', 62, 'Recupero 2: parliamone insieme', '7 giorni dopo l''iscrizione, se non ha ancora acquistato nulla e ha accettato la newsletter', array['nome']::text[], $j${
  "it": {"oggetto": "Vuoi mettere ordine insieme a me?", "testo": "Ciao {nome},\n\nogni situazione è diversa, e a volte serve solo qualcuno che ti aiuti a vedere i prossimi passi con chiarezza.\n\nNella consulenza ti ascolto, mettiamo in ordine la tua situazione e capiamo insieme quali professionisti possono aiutarti. Non sostituisce l'avvocato, ma ti aiuta ad arrivarci con le idee chiare, senza spendere soldi e tempo per niente.\n\nScegli tu il giorno e l'ora dalla tua area.\n\nOlga", "pulsante": "Prenota la consulenza"},
  "en": {"oggetto": "Shall we sort things out together?", "testo": "Hi {nome},\n\nevery situation is different, and sometimes you just need someone to help you see the next steps clearly.\n\nIn a consultation I listen to you, we put your situation in order and work out together which professionals can help. It doesn't replace a lawyer, but it helps you get there with a clear head, without wasting money and time.\n\nYou choose the day and time from your area.\n\nOlga", "pulsante": "Book the consultation"},
  "fr": {"oggetto": "On fait le point ensemble ?", "testo": "Bonjour {nome},\n\nchaque situation est différente, et parfois il suffit de quelqu'un qui t'aide à voir clairement les prochaines étapes.\n\nPendant la consultation, je t'écoute, nous mettons ta situation en ordre et nous voyons ensemble quels professionnels peuvent t'aider. Cela ne remplace pas l'avocat, mais t'aide à y arriver les idées claires, sans perdre ni argent ni temps.\n\nTu choisis le jour et l'heure depuis ton espace.\n\nOlga", "pulsante": "Réserver la consultation"},
  "ru": {"oggetto": "Разберёмся вместе?", "testo": "Привет, {nome}!\n\nКаждая ситуация особенная, и иногда нужен просто человек, который поможет ясно увидеть следующие шаги.\n\nНа консультации я тебя выслушаю, мы приведём ситуацию в порядок и вместе поймём, какие специалисты могут помочь. Это не заменяет адвоката, но помогает прийти к нему с ясной головой, не тратя зря деньги и время.\n\nДень и время выбираешь сама в кабинете.\n\nОльга", "pulsante": "Записаться на консультацию"}}$j$::jsonb),
 ('recupero_ultima', true, 'dopo', 63, 'Recupero: l''ultima email (senza consenso)', '3 giorni dopo l''iscrizione, se non ha acquistato nulla e NON ha accettato la newsletter. Una volta sola, poi più nulla', array['nome']::text[], $j${
  "it": {"oggetto": "{nome}, ti scrivo una volta sola", "testo": "Ciao {nome},\n\nti scrivo una volta sola, perché non hai scelto di ricevere la newsletter e rispetto la tua scelta: questa è l'ultima email di questo tipo che ricevi da me.\n\nVolevo solo ricordarti che nella tua area gratuita ci sono guide, strumenti pratici, uno spazio sicuro per i documenti e professionisti verificati, quando ti serviranno. E che, se vuoi parlarne, puoi prenotare una consulenza con me.\n\nSe un giorno vorrai restare aggiornata, puoi attivare la newsletter dal tuo profilo.\n\nOlga", "pulsante": "Entra nella tua area"},
  "en": {"oggetto": "{nome}, I'm writing to you just once", "testo": "Hi {nome},\n\nI'm writing to you just once, because you didn't choose to receive the newsletter and I respect your choice: this is the last email of this kind you'll get from me.\n\nI just wanted to remind you that your free area has guides, practical tools, a safe place for your documents and verified professionals for when you need them. And that, if you'd like to talk, you can book a consultation with me.\n\nIf one day you want to stay up to date, you can turn on the newsletter in your profile.\n\nOlga", "pulsante": "Go to your area"},
  "fr": {"oggetto": "{nome}, je t'écris une seule fois", "testo": "Bonjour {nome},\n\nje t'écris une seule fois, car tu n'as pas choisi de recevoir la newsletter et je respecte ton choix : c'est le dernier email de ce type que tu recevras de ma part.\n\nJe voulais seulement te rappeler que ton espace gratuit contient des guides, des outils pratiques, un endroit sûr pour tes documents et des professionnels vérifiés pour quand tu en auras besoin. Et que, si tu veux en parler, tu peux réserver une consultation avec moi.\n\nSi un jour tu veux rester informée, tu peux activer la newsletter depuis ton profil.\n\nOlga", "pulsante": "Accéder à mon espace"},
  "ru": {"oggetto": "{nome}, пишу тебе только один раз", "testo": "Привет, {nome}!\n\nПишу тебе только один раз: ты не выбрала рассылку, и я уважаю твоё решение — это последнее письмо такого рода от меня.\n\nХотела лишь напомнить, что в бесплатном кабинете есть руководства, практические инструменты, надёжное место для документов и проверенные специалисты — когда понадобятся. А если захочешь поговорить, можно записаться ко мне на консультацию.\n\nЕсли когда-нибудь захочешь получать новости, рассылку можно включить в профиле.\n\nОльга", "pulsante": "Войти в кабинет"}}$j$::jsonb),
 ('consulenza_ripensaci', true, 'dopo', 64, 'Ha guardato la consulenza ma non l''ha presa', 'Il giorno dopo aver aperto la pagina della consulenza senza acquistarla, con consenso alla newsletter. Una volta sola', array['nome']::text[], $j${
  "it": {"oggetto": "Hai qualche dubbio sulla consulenza?", "testo": "Ciao {nome},\n\nho visto che hai dato un'occhiata alla consulenza. È normale avere dei dubbi: è un passo importante.\n\nTi dico com'è: un'ora in cui ti ascolto senza giudicare, mettiamo in ordine la tua situazione e ne esci con i prossimi passi chiari e i nomi dei professionisti giusti per te.\n\nSe vuoi chiedermi qualcosa prima, rispondi a questa email.\n\nOlga", "pulsante": "Rivedi la consulenza"},
  "en": {"oggetto": "Any doubts about the consultation?", "testo": "Hi {nome},\n\nI saw you had a look at the consultation. It's normal to have doubts: it's an important step.\n\nHere's what it's like: an hour where I listen to you without judging, we put your situation in order and you leave with clear next steps and the names of the right professionals for you.\n\nIf you'd like to ask me something first, reply to this email.\n\nOlga", "pulsante": "See the consultation"},
  "fr": {"oggetto": "Tu as des doutes sur la consultation ?", "testo": "Bonjour {nome},\n\nj'ai vu que tu as regardé la consultation. C'est normal d'avoir des doutes : c'est un pas important.\n\nVoilà comment ça se passe : une heure où je t'écoute sans juger, nous mettons ta situation en ordre et tu repars avec des prochaines étapes claires et les noms des bons professionnels pour toi.\n\nSi tu veux me demander quelque chose avant, réponds à cet email.\n\nOlga", "pulsante": "Revoir la consultation"},
  "ru": {"oggetto": "Есть сомнения насчёт консультации?", "testo": "Привет, {nome}!\n\nЯ видела, что ты смотрела страницу консультации. Сомневаться нормально: это важный шаг.\n\nВот как это проходит: час, когда я слушаю тебя без осуждения, мы приводим ситуацию в порядок, и ты уходишь с ясными следующими шагами и именами подходящих специалистов.\n\nЕсли хочешь сначала что-то спросить, ответь на это письмо.\n\nОльга", "pulsante": "Посмотреть консультацию"}}$j$::jsonb),
 ('prenota_promemoria', true, 'dopo', 65, 'Consulenza pagata ma non ancora prenotata', 'Il giorno dopo l''acquisto, se non ha ancora scelto giorno e ora (a tutte)', array['nome']::text[], $j${
  "it": {"oggetto": "Scegli il giorno della tua consulenza", "testo": "Ciao {nome},\n\ngrazie per aver scelto la consulenza. Manca solo un passo: scegliere il giorno e l'ora che ti vanno meglio.\n\nCi vuole un minuto.\n\nOlga", "pulsante": "Scegli giorno e ora"},
  "en": {"oggetto": "Choose the day of your consultation", "testo": "Hi {nome},\n\nthank you for choosing the consultation. Just one step left: choose the day and time that suit you best.\n\nIt takes a minute.\n\nOlga", "pulsante": "Choose day and time"},
  "fr": {"oggetto": "Choisis le jour de ta consultation", "testo": "Bonjour {nome},\n\nmerci d'avoir choisi la consultation. Il ne reste qu'une étape : choisir le jour et l'heure qui te conviennent le mieux.\n\nÇa prend une minute.\n\nOlga", "pulsante": "Choisir le jour et l'heure"},
  "ru": {"oggetto": "Выбери день консультации", "testo": "Привет, {nome}!\n\nСпасибо, что выбрала консультацию. Остался один шаг: выбрать удобные день и время.\n\nЭто займёт минуту.\n\nОльга", "pulsante": "Выбрать день и время"}}$j$::jsonb),
 ('recensione_richiesta', true, 'dopo', 66, 'Com''è andata la consulenza? (recensione)', 'Il giorno dopo la consulenza con Olga', array['nome']::text[], $j${
  "it": {"oggetto": "{nome}, com'è andata?", "testo": "Ciao {nome},\n\ngrazie per il tempo che mi hai dedicato ieri. Mi piacerebbe sapere com'è andata per te: due righe e qualche stella mi aiutano a migliorare.\n\nSe vuoi, la tua opinione può aiutare anche altre donne che stanno vivendo quello che hai vissuto tu: decidi tu se pubblicarla e con quale nome.\n\nOlga", "pulsante": "Dimmi com'è andata"},
  "en": {"oggetto": "{nome}, how did it go?", "testo": "Hi {nome},\n\nthank you for the time you gave me yesterday. I'd love to know how it went for you: a couple of lines and a few stars help me improve.\n\nIf you like, your opinion can also help other women going through what you've been through: you decide whether to publish it and under what name.\n\nOlga", "pulsante": "Tell me how it went"},
  "fr": {"oggetto": "{nome}, comment ça s'est passé ?", "testo": "Bonjour {nome},\n\nmerci pour le temps que tu m'as accordé hier. J'aimerais savoir comment ça s'est passé pour toi : deux lignes et quelques étoiles m'aident à m'améliorer.\n\nSi tu veux, ton avis peut aussi aider d'autres femmes qui vivent ce que tu as vécu : c'est toi qui décides de le publier et sous quel nom.\n\nOlga", "pulsante": "Dis-moi comment ça s'est passé"},
  "ru": {"oggetto": "{nome}, как всё прошло?", "testo": "Привет, {nome}!\n\nСпасибо за время, которое ты мне вчера уделила. Мне очень хочется узнать, как это было для тебя: пара строк и несколько звёзд помогают мне становиться лучше.\n\nЕсли хочешь, твой отзыв может помочь и другим женщинам, которые проходят через то же: ты сама решаешь, публиковать ли его и под каким именем.\n\nОльга", "pulsante": "Рассказать, как прошло"}}$j$::jsonb),
 ('premio_invito', true, 'dopo', 67, 'La tua amica ha acquistato: ecco il tuo sconto', 'Quando un''amica invitata con il link personale fa il primo acquisto', array['nome', 'con', 'sconto']::text[], $j${
  "it": {"oggetto": "Grazie! Hai uno sconto del {sconto}", "testo": "Ciao {nome},\n\n{con}, che hai invitato tu, si è appena affidata a Nocanty. Grazie di cuore per il passaparola: è il modo più bello per aiutare un'altra donna.\n\nPer ringraziarti hai uno sconto del {sconto} sul tuo prossimo acquisto. Lo trovi già applicato quando acquisti.\n\nOlga", "pulsante": "Vedi il tuo sconto"},
  "en": {"oggetto": "Thank you! You have a {sconto} discount", "testo": "Hi {nome},\n\n{con}, whom you invited, has just trusted Nocanty. Heartfelt thanks for spreading the word: it's the most beautiful way to help another woman.\n\nTo thank you, you have a {sconto} discount on your next purchase. You'll find it already applied when you buy.\n\nOlga", "pulsante": "See your discount"},
  "fr": {"oggetto": "Merci ! Tu as une réduction de {sconto}", "testo": "Bonjour {nome},\n\n{con}, que tu as invitée, vient de faire confiance à Nocanty. Merci du fond du cœur pour le bouche-à-oreille : c'est la plus belle façon d'aider une autre femme.\n\nPour te remercier, tu as une réduction de {sconto} sur ton prochain achat. Tu la trouves déjà appliquée au moment de l'achat.\n\nOlga", "pulsante": "Voir ma réduction"},
  "ru": {"oggetto": "Спасибо! У тебя скидка {sconto}", "testo": "Привет, {nome}!\n\n{con}, которую ты пригласила, только что доверилась Nocanty. От всего сердца спасибо за рекомендацию: это самый красивый способ помочь другой женщине.\n\nВ благодарность у тебя скидка {sconto} на следующую покупку. Она применится автоматически.\n\nОльга", "pulsante": "Посмотреть скидку"}}$j$::jsonb),
 ('recensione_nuova', true, 'staff', 18, 'Nuova recensione da approvare', 'Allo staff, quando arriva una recensione', array['con', 'voto']::text[], $j${
  "it": {"oggetto": "Nuova recensione di {con}: {voto} stelle", "testo": "{con} ha lasciato una recensione con {voto} stelle. La trovi in Marketing → Recensioni.", "pulsante": "Apri le recensioni"},
  "en": {"oggetto": "New review by {con}: {voto} stars", "testo": "{con} left a {voto}-star review. You'll find it in Marketing → Reviews.", "pulsante": "Open reviews"},
  "fr": {"oggetto": "Nouvel avis de {con} : {voto} étoiles", "testo": "{con} a laissé un avis {voto} étoiles. Tu le trouves dans Marketing → Avis.", "pulsante": "Ouvrir les avis"},
  "ru": {"oggetto": "Новый отзыв от {con}: {voto} звёзд", "testo": "{con} оставил(а) отзыв на {voto} звёзд. Он в разделе Маркетинг → Отзывы.", "pulsante": "Открыть отзывы"}}$j$::jsonb)
on conflict (evento) do update set gruppo = excluded.gruppo, ordine = excluded.ordine, titolo = excluded.titolo,
  quando = excluded.quando, variabili = excluded.variabili, testi_suggeriti = excluded.testi_suggeriti;

-- ── Avvisi in alto: anche le recensioni, il passaparola e gli eventi ──
create or replace function public.admin_avvisi() returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare fare jsonb := '[]'; urg jsonb := '[]'; nov jsonb := '[]'; n int; v_tot int; soglia int; r record;
begin
  if not public.df_is_staff() then return jsonb_build_object('da_fare', fare, 'urgenti', urg, 'novita', nov); end if;

  -- Contenuti da approvare: urgenti se escono entro 3 ore (o l'ora è già passata)
  begin
    for r in
      select 'articolo' t, min(programmato_il) q, count(distinct coalesce(gruppo_id, id)) c from public.articoli_blog where stato = 'da_approvare'
      union all select 'post', min(programmato_il), count(*) from public.post_social where stato = 'da_approvare'
      union all select 'newsletter', min(programmata_il), count(*) from public.campagne_email where stato = 'da_approvare'
      union all select 'gruppi', min(dal), count(*) from public.post_gruppi where stato = 'da_approvare'
    loop
      if r.c > 0 then
        if r.q is not null and r.q < now() + interval '3 hours' then
          urg := urg || jsonb_build_object('tipo', 'approva', 'testo', r.c || ' ' || case r.t when 'articolo' then case when r.c = 1 then 'articolo' else 'articoli' end when 'post' then 'post social' when 'newsletter' then 'newsletter' else 'post per i gruppi' end
                 || ' da approvare: il primo esce ' || case when r.q < now() then 'adesso (orario passato)' else 'entro 3 ore' end, 'link', '/dashboard/admin/marketing/in-attesa', 'quando', r.q);
        else
          fare := fare || jsonb_build_object('tipo', 'approva', 'testo', r.c || ' ' || case r.t when 'articolo' then case when r.c = 1 then 'articolo' else 'articoli' end when 'post' then 'post social' when 'newsletter' then 'newsletter' else 'post per i gruppi' end || ' da approvare', 'link', '/dashboard/admin/marketing/in-attesa', 'quando', r.q);
        end if;
      end if;
    end loop;
  exception when others then null; end;

  -- Assistenza: messaggi aperti (urgenti dopo 24 ore senza risposta)
  begin
    for r in select id, titolo, created_at from public.tickets where stato = 'aperto' order by created_at loop
      if r.created_at < now() - interval '24 hours' then
        urg := urg || jsonb_build_object('tipo', 'assistenza', 'testo', 'Senza risposta da più di 24 ore: «' || left(coalesce(r.titolo, 'messaggio'), 60) || '»', 'link', '/dashboard/admin/assistenza/' || r.id, 'quando', r.created_at);
      else
        fare := fare || jsonb_build_object('tipo', 'assistenza', 'testo', 'Rispondere a «' || left(coalesce(r.titolo, 'messaggio'), 60) || '»', 'link', '/dashboard/admin/assistenza/' || r.id, 'quando', r.created_at);
      end if;
    end loop;
  exception when others then null; end;

  -- Candidature dei professionisti da verificare (urgenti dopo 48 ore)
  begin
    for r in select p.id, public.df_nome(p.profile_id) nome, pr.created_at from public.professionisti p join public.profiles pr on pr.id = p.profile_id where p.stato_verifica = 'in_attesa' loop
      if r.created_at < now() - interval '48 hours' then
        urg := urg || jsonb_build_object('tipo', 'candidatura', 'testo', 'Candidatura ferma da più di 48 ore: ' || coalesce(r.nome, 'professionista'), 'link', '/dashboard/admin/professionisti/' || r.id, 'quando', r.created_at);
      else
        fare := fare || jsonb_build_object('tipo', 'candidatura', 'testo', 'Verificare la candidatura di ' || coalesce(r.nome, 'un professionista'), 'link', '/dashboard/admin/professionisti/' || r.id, 'quando', r.created_at);
      end if;
    end loop;
  exception when others then null; end;

  -- Gruppi: post da pubblicare a mano e gruppi trovati dall'IA
  begin
    select count(*) into n from public.post_gruppi p join public.gruppi_community g on g.id = p.gruppo_id where p.stato = 'da_pubblicare' and p.dal <= now() and not g.collegato;
    if n > 0 then fare := fare || jsonb_build_object('tipo', 'gruppi', 'testo', n || ' post da pubblicare nei gruppi', 'link', '/dashboard/admin/marketing/gruppi', 'quando', now()); end if;
    select count(*) into n from public.gruppi_community where stato = 'proposto';
    if n > 0 then fare := fare || jsonb_build_object('tipo', 'gruppi', 'testo', n || ' gruppi trovati dall''IA da valutare', 'link', '/dashboard/admin/marketing/gruppi', 'quando', now()); end if;
  exception when others then null; end;

  -- Recensioni da approvare (quelle con 1-2 stelle sono urgenti: meglio che Olga scriva subito)
  begin
    for r in select id, voto, public.df_nome(profile_id) nome, created_at from public.recensioni where stato = 'in_attesa' order by created_at loop
      if r.voto <= 2 then
        urg := urg || jsonb_build_object('tipo', 'recensione', 'testo', 'Recensione con ' || r.voto || ' stelle da ' || coalesce(nullif(r.nome, ''), 'una cliente') || ': meglio scriverle', 'link', '/dashboard/admin/marketing/recensioni', 'quando', r.created_at);
      else
        fare := fare || jsonb_build_object('tipo', 'recensione', 'testo', 'Recensione con ' || r.voto || ' stelle da approvare', 'link', '/dashboard/admin/marketing/recensioni', 'quando', r.created_at);
      end if;
    end loop;
  exception when others then null; end;

  -- Pezzi del marketing fermi
  begin
    select count(*) into n from public.articoli_blog where stato = 'programmato' and programmato_il < now() - interval '20 minutes';
    select n + count(*) into n from public.campagne_email where stato = 'programmata' and programmata_il < now() - interval '20 minutes';
    if n > 0 then urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', 'Il giro automatico è fermo: ' || n || ' contenuti dovevano già uscire', 'link', '/dashboard/admin/marketing/console', 'quando', now()); end if;
    select count(*) into n from public.richieste_guide where not email_inviata and created_at < now() - interval '30 minutes';
    if n > 0 then urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', n || ' guide richieste non sono state inviate', 'link', '/dashboard/admin/marketing/console', 'quando', now()); end if;
    for r in select canale from public.canali_social where collegato and ultimo_errore is not null loop
      urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', 'Il collegamento con ' || initcap(r.canale) || ' dà errore', 'link', '/dashboard/admin/marketing/canali', 'quando', now());
    end loop;
    for r in select nome from public.gruppi_community where collegato and ultimo_errore is not null loop
      urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', 'Telegram: il gruppo «' || left(r.nome, 50) || '» dà errore', 'link', '/dashboard/admin/marketing/collegamenti', 'quando', now());
    end loop;
    select count(*) into n from public.post_social where stato = 'errore' and created_at > now() - interval '7 days';
    if n > 0 then urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', n || ' post social non sono usciti', 'link', '/dashboard/admin/marketing/social', 'quando', now()); end if;
  exception when others then null; end;

  -- Novità: le cose belle degli ultimi 30 giorni
  begin
    select coalesce(jsonb_agg(x order by (x->>'quando') desc), '[]') into nov from (
      select jsonb_build_object('tipo', 'iscritta', 'testo', 'Nuova iscritta: ' || coalesce(nullif(trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')), ''), 'senza nome'), 'link', '/dashboard/admin/clienti/' || id, 'quando', created_at) x
        from public.profiles where role in ('cliente', 'utente') and created_at > now() - interval '30 days'
      union all
      select jsonb_build_object('tipo', 'professionista', 'testo', 'Nuovo professionista: ' || coalesce(public.df_nome(p.profile_id), ''), 'link', '/dashboard/admin/professionisti/' || p.id, 'quando', pr.created_at)
        from public.professionisti p join public.profiles pr on pr.id = p.profile_id where pr.created_at > now() - interval '30 days'
      union all
      select jsonb_build_object('tipo', 'newsletter', 'testo', 'Nuova iscritta alla newsletter: ' || coalesce(nullif(trim(coalesce(nome, '')), ''), email), 'link', '/dashboard/admin/newsletter', 'quando', newsletter_consenso_il)
        from public.profiles where newsletter and newsletter_consenso_il > now() - interval '30 days' and newsletter_consenso_il > created_at + interval '1 minute'
      union all
      select jsonb_build_object('tipo', 'guida', 'testo', case when newsletter then 'Email da una guida, con newsletter: ' else 'Email da una guida: ' end || coalesce(nullif(nome, ''), email), 'link', '/dashboard/admin/newsletter', 'quando', created_at)
        from public.contatti_email where created_at > now() - interval '30 days'
      union all
      select jsonb_build_object('tipo', 'pagamento', 'testo', case when tipo = 'abbonamento_pagato' then 'Abbonamento pagato da ' || coalesce(dati->>'con', '') || coalesce(' · € ' || (dati->>'importo'), '') else 'Nuovo acquisto di ' || coalesce(dati->>'con', '') || coalesce(': ' || (dati->>'prodotto'), '') end, 'link', coalesce(link, '/dashboard/admin/vendite'), 'quando', created_at)
        from public.notifiche_utente where profile_id = auth.uid() and tipo in ('acquisto_nuovo', 'abbonamento_pagato') and created_at > now() - interval '30 days'
      union all
      select jsonb_build_object('tipo', 'recensione', 'testo', 'Recensione con ' || voto || ' stelle', 'link', '/dashboard/admin/marketing/recensioni', 'quando', created_at)
        from public.recensioni where voto >= 4 and created_at > now() - interval '30 days'
      union all
      select jsonb_build_object('tipo', 'passaparola', 'testo', 'Nuova iscritta col passaparola: ' || coalesce(nullif(trim(coalesce(nome, '')), ''), 'senza nome'), 'link', '/dashboard/admin/clienti/' || id, 'quando', created_at)
        from public.profiles where invitata_da is not null and created_at > now() - interval '30 days'
      union all
      select jsonb_build_object('tipo', 'eventi', 'testo', 'Vuole essere avvisata degli eventi: ' || coalesce(nullif(trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')), ''), email) || coalesce(' (' || eventi_citta || ')', ''), 'link', '/dashboard/admin/clienti/' || id, 'quando', eventi_il)
        from public.profiles where eventi_avvisami and eventi_il > now() - interval '30 days'
    ) s;
  exception when others then null; end;

  -- Traguardi: soglie di iscritte superate negli ultimi 30 giorni e record di visite dell'ultima settimana
  begin
    select count(*) into v_tot from public.profiles where role in ('cliente', 'utente');
    foreach soglia in array array[10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000] loop
      select count(*) into n from public.profiles where role in ('cliente', 'utente') and created_at <= now() - interval '30 days';
      if v_tot >= soglia and n < soglia then
        nov := jsonb_build_array(jsonb_build_object('tipo', 'traguardo', 'testo', 'Traguardo: ' || soglia || ' iscritte!', 'link', '/dashboard/admin/clienti', 'quando', now())) || nov;
      end if;
    end loop;
    select sum(visite) into n from public.visite_pagine where giorno >= (date_trunc('week', now() at time zone 'Europe/Zurich') - interval '7 days')::date and giorno < date_trunc('week', now() at time zone 'Europe/Zurich')::date;
    if n > 0 and n > coalesce((select max(s) from (select sum(visite) s from public.visite_pagine
         where giorno < (date_trunc('week', now() at time zone 'Europe/Zurich') - interval '7 days')::date group by date_trunc('week', giorno)) w), 0) then
      nov := jsonb_build_array(jsonb_build_object('tipo', 'traguardo', 'testo', 'Record di visite: ' || n || ' la settimana scorsa', 'link', '/dashboard/admin/marketing', 'quando', date_trunc('week', now()))) || nov;
    end if;
  exception when others then null; end;

  return jsonb_build_object('da_fare', fare, 'urgenti', urg, 'novita', coalesce(nov, '[]'::jsonb));
end $f$;
grant execute on function public.admin_avvisi() to authenticated;

-- ── Eventi: i nostri gruppi Telegram e Facebook, visibili a tutte (il resto è per le iscritte) ──
create or replace function public.gruppi_pubblici() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'piattaforma', piattaforma, 'link', link, 'lingua', lingua, 'luogo', luogo,
           'tipo', telegram_tipo) order by piattaforma desc, lingua, nome), '[]'::jsonb)
    from public.gruppi_community where stato = 'nostro' and piattaforma in ('telegram', 'facebook') and link ~ '^https://'
$$;
grant execute on function public.gruppi_pubblici() to anon, authenticated;

-- Link tracciato ai nostri gruppi (www.nocanty.com/entra/CODICE): conta la visita e porta al gruppo
create or replace function public.link_gruppo(p_codice text) returns text
language sql stable security definer set search_path = public as $$
  select link from public.gruppi_community where codice = p_codice and stato = 'nostro' and link ~ '^https://' limit 1
$$;
grant execute on function public.link_gruppo(text) to anon, authenticated;

