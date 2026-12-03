-- Fase 6 del kit Pilota: la porta delle bozze.
-- Il compito programmato di Claude (venerdì) legge il contesto e manda articoli, newsletter e post da approvare,
-- attraverso il connettore Supabase: due funzioni SQL, eseguibili solo dal server (non da anon o authenticated).
-- I controlli (parole vietate, lunghezze, calendario, regola delle 2 ore, canali) li fa il database.

alter table public.social_posts add column if not exists audience text not null default 'imprenditori';
alter table public.social_posts add column if not exists image_spec jsonb;

update nocanty_private.settings set value = value
  || jsonb_build_object('parole_vietate', coalesce(value->'parole_vietate',
       '["diventa ricco","guadagno garantito","guadagni garantiti","soldi facili","metodo infallibile","il segreto","successo garantito","rendita passiva garantita"]'::jsonb))
  || jsonb_build_object('linee', coalesce(value->'linee', jsonb_build_object(
       'imprenditori', 'Parla Antonio Nocera in prima persona, Business Coach e Venture Architect. Pubblico: chi ha un''idea di impresa e vuole capire se regge, prima di spendere. Tono diretto, concreto, caldo, senza enfasi. Si parte dal metodo del libro «Il problema milionario» (mercato ricco, micronicchia, soluzione, struttura, metodo commerciale, mentalità). Esempi pratici, mai casi reali riconoscibili né nomi di clienti. Mai promesse di guadagno o cifre garantite. Niente consigli legali o fiscali: si rimanda a un professionista. Niente tono da guru («segreto», «metodo infallibile»). Chiusura: invito a presentare la propria idea o a iscriversi alla newsletter.',
       'academy', 'Parla Antonio Nocera in prima persona. Pubblico: chi vuole imparare a costruire un''impresa con i corsi dell''Academy. Tono da insegnante pratico: un concetto per volta, esercizi, esempi. Mai promesse di guadagno, niente consigli legali o fiscali, niente nomi di clienti, niente tono da guru. Chiusura: invito a scoprire l''Academy o a scaricare la guida gratuita.')))
where key = 'marketing';

-- Settimana di uscita del giro (stesse regole del sito: si esce dal primo «giorno di partenza» dopo oggi).
create or replace function nocanty_private.next_cycle(p_now timestamptz default now())
returns jsonb language plpgsql stable set search_path = '' as $$
declare c jsonb; today date; dow int; ahead int; s date; before_approve int; approve_by timestamptz;
begin
  select coalesce(value->'cycle', '{"prepare_day":5,"prepare_time":"09:00","approve_day":7,"approve_time":"23:59","start_day":1}'::jsonb)
    into c from nocanty_private.settings where key = 'marketing';
  today := (p_now at time zone 'Europe/Zurich')::date;
  dow := extract(isodow from today)::int;
  ahead := ((c->>'start_day')::int - dow + 7) % 7;
  if ahead = 0 then ahead := 7; end if;
  s := today + ahead;
  before_approve := ((c->>'start_day')::int - (c->>'approve_day')::int + 7) % 7;
  approve_by := ((s - before_approve)::text || ' ' || (c->>'approve_time'))::timestamp at time zone 'Europe/Zurich';
  return jsonb_build_object('inizio', s, 'fine', s + 6, 'scadenza_approvazione', approve_by,
    'settimana', to_char(s, 'IYYY') || '-W' || to_char(s, 'IW'));
end $$;

create or replace function public.nocanty_private_bozze_contesto()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m jsonb; w jsonb;
begin
  select value into m from nocanty_private.settings where key = 'marketing';
  w := nocanty_private.next_cycle();
  return jsonb_build_object(
    'oggi', to_char(now() at time zone 'Europe/Zurich', 'YYYY-MM-DD HH24:MI'),
    'settimana', w,
    'marketing_ia_acceso', coalesce((m->>'ai_enabled')::boolean, true),
    'gia_preparata', m->>'last_week' = w->>'settimana',
    'pubblici', m->'audiences',
    'piano_settimana', m->'plan',
    'linee_editoriali', m->'linee',
    'parole_vietate', m->'parole_vietate',
    'canali_social', jsonb_build_object(
      'configurati', coalesce(m->'social_daily'->'channels', '[]'::jsonb),
      'collegati', coalesce((select jsonb_agg(channel) from public.social_accounts where status = 'connected'), '[]'::jsonb)),
    'lingue', jsonb_build_object('articoli', '["it","en"]'::jsonb, 'newsletter', '["it","en"]'::jsonb, 'social', '["it"]'::jsonb),
    'argomenti_blog', (select jsonb_agg(slug) from public.blog_topics),
    'articoli_esistenti', coalesce((select jsonb_agg(jsonb_build_object('titolo', title_it, 'slug', slug, 'uscito', publish_at) order by publish_at desc)
       from (select title_it, slug, publish_at from public.blog_posts where status = 'published' order by publish_at desc limit 60) b), '[]'::jsonb),
    'articoli_in_arrivo', coalesce((select jsonb_agg(jsonb_build_object('titolo', title, 'quando', scheduled_at, 'pubblico', audience))
       from nocanty_private.marketing_items where kind = 'article' and status in ('waiting','approved')), '[]'::jsonb),
    'gia_in_calendario', jsonb_build_object(
      'post', coalesce((select jsonb_agg(jsonb_build_object('canale', channel, 'quando', scheduled_at, 'pubblico', audience, 'tipo', kind))
         from public.social_posts where status in ('needs_approval','scheduled') and scheduled_at >= now()), '[]'::jsonb),
      'articoli_newsletter', coalesce((select jsonb_agg(jsonb_build_object('tipo', kind, 'quando', scheduled_at, 'pubblico', audience))
         from nocanty_private.marketing_items where status in ('waiting','approved') and scheduled_at >= now()), '[]'::jsonb)),
    'iscrizioni', jsonb_build_object(
      'ultimi_7_giorni', coalesce((select jsonb_object_agg(list, n) from (select list, count(*) n from nocanty_private.email_list_members where created_at > now() - interval '7 days' group by list) x), '{}'::jsonb),
      'ultimi_28_giorni', coalesce((select jsonb_object_agg(list, n) from (select list, count(*) n from nocanty_private.email_list_members where created_at > now() - interval '28 days' group by list) x), '{}'::jsonb)),
    'knowledge_base', coalesce((select jsonb_agg(jsonb_build_object('titolo', title, 'testo', left(content, 6000))) from nocanty_private.kb_sources where active), '[]'::jsonb),
    'link', jsonb_build_object('sito', 'https://www.nocanty.com', 'presenta_la_tua_idea', 'https://www.nocanty.com/business-coaching',
      'academy', 'https://www.nocanty.com/academy', 'blog', 'https://www.nocanty.com/blog', 'laboratorio', 'https://www.nocanty.com/laboratorio', 'libri', 'https://www.nocanty.com/libri'),
    'modelli_post', jsonb_build_object(
      'grafico', 'Immagine disegnata da ChatGPT con un titolo sopra: serve immagine_prompt (in inglese, scena reale, niente testo) e titolo_immagine (max 90 caratteri).',
      'scritta', 'Una frase su sfondo con il logo AN e #nocanty: serve frase (max 220 caratteri) e facoltativo sfondo_prompt (in inglese).'));
end $$;

create or replace function nocanty_private.has_banned(p_text text, p_words jsonb)
returns text language sql immutable set search_path = '' as $$
  select w from jsonb_array_elements_text(coalesce(p_words, '[]'::jsonb)) w
  where length(w) > 0 and lower(coalesce(p_text, '')) like '%' || lower(w) || '%' limit 1
$$;

create or replace function public.nocanty_private_bozze_invia(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m jsonb; w jsonb; banned jsonb; errors text[] := '{}'; it jsonb; i int := 0; t timestamptz; d date; hhmm text; aud text;
  bad text; slots jsonb; channels jsonb; plan jsonb; n_art int := 0; n_news int := 0; n_post int := 0; ok_slot boolean;
begin
  select value into m from nocanty_private.settings where key = 'marketing';
  if not coalesce((m->>'ai_enabled')::boolean, true) then
    return jsonb_build_object('ok', false, 'errori', jsonb_build_array('Marketing IA spento: niente da preparare.'));
  end if;
  w := nocanty_private.next_cycle();
  banned := m->'parole_vietate';
  plan := coalesce(m->'plan', '{}'::jsonb);
  channels := coalesce(m->'social_daily'->'channels', '[]'::jsonb) || coalesce((select jsonb_agg(channel) from public.social_accounts where status = 'connected'), '[]'::jsonb);
  slots := '[]'::jsonb;

  -- Articoli
  for it in select * from jsonb_array_elements(coalesce(p->'articoli', '[]'::jsonb)) loop
    i := i + 1; aud := coalesce(it->>'pubblico', 'imprenditori');
    if aud not in ('imprenditori','academy') then errors := errors || format('articolo %s: pubblico «%s» non valido', i, aud); end if;
    if length(coalesce(it->>'titolo','')) not between 10 and 90 then errors := errors || format('articolo %s: titolo tra 10 e 90 caratteri', i); end if;
    if length(coalesce(it->>'estratto','')) not between 40 and 200 then errors := errors || format('articolo %s: estratto tra 40 e 200 caratteri', i); end if;
    if length(coalesce(it->>'contenuto','')) not between 2500 and 15000 then errors := errors || format('articolo %s: contenuto tra 2500 e 15000 caratteri', i); end if;
    if length(coalesce(it->>'contenuto_en','')) < 1500 then errors := errors || format('articolo %s: manca la versione inglese', i); end if;
    bad := nocanty_private.has_banned(concat_ws(' ', it->>'titolo', it->>'estratto', it->>'contenuto', it->>'titolo_en', it->>'contenuto_en'), banned);
    if bad is not null then errors := errors || format('articolo %s: parola vietata «%s»', i, bad); end if;
    begin t := (it->>'programmato_il')::timestamptz; exception when others then t := null; end;
    if t is null then errors := errors || format('articolo %s: programmato_il mancante', i);
    else
      d := (t at time zone 'Europe/Zurich')::date; hhmm := to_char(t at time zone 'Europe/Zurich', 'HH24:MI');
      if d < (w->>'inizio')::date or d > (w->>'fine')::date then errors := errors || format('articolo %s: fuori dalla settimana %s–%s', i, w->>'inizio', w->>'fine'); end if;
      if (m->'audiences'->aud->>'decide') = 'io' and not coalesce((plan->'blog'->(extract(isodow from d)::text)) ? (hhmm || case when aud = 'academy' then '|academy' else '' end), false) then
        errors := errors || format('articolo %s: %s alle %s non è un orario del calendario per %s', i, d, hhmm, aud); end if;
    end if;
    n_art := n_art + 1;
  end loop;
  for aud in select unnest(array['imprenditori','academy']) loop
    if (select count(*) from jsonb_array_elements(coalesce(p->'articoli','[]'::jsonb)) x where coalesce(x->>'pubblico','imprenditori') = aud)
       > coalesce((m->'audiences'->aud->'limiti'->>'articoli')::int, 1) then errors := errors || format('troppi articoli per %s (limite %s)', aud, m->'audiences'->aud->'limiti'->>'articoli'); end if;
  end loop;

  -- Newsletter
  i := 0;
  for it in select * from jsonb_array_elements(coalesce(p->'newsletter', '[]'::jsonb)) loop
    i := i + 1; aud := coalesce(it->>'pubblico', 'imprenditori');
    if length(coalesce(it->>'oggetto','')) not between 10 and 70 then errors := errors || format('newsletter %s: oggetto tra 10 e 70 caratteri', i); end if;
    if length(coalesce(it->>'contenuto','')) not between 900 and 6000 then errors := errors || format('newsletter %s: contenuto tra 900 e 6000 caratteri', i); end if;
    bad := nocanty_private.has_banned(concat_ws(' ', it->>'oggetto', it->>'contenuto', it->>'contenuto_en'), banned);
    if bad is not null then errors := errors || format('newsletter %s: parola vietata «%s»', i, bad); end if;
    begin t := (it->>'programmato_il')::timestamptz; exception when others then t := null; end;
    if t is null or (t at time zone 'Europe/Zurich')::date not between (w->>'inizio')::date and (w->>'fine')::date then
      errors := errors || format('newsletter %s: programmato_il deve stare nella settimana %s–%s', i, w->>'inizio', w->>'fine'); end if;
    n_news := n_news + 1;
  end loop;

  -- Post social
  i := 0;
  for it in select * from jsonb_array_elements(coalesce(p->'post', '[]'::jsonb)) loop
    i := i + 1; aud := coalesce(it->>'pubblico', 'imprenditori');
    if aud not in ('imprenditori','academy') then errors := errors || format('post %s: pubblico non valido', i); end if;
    if not channels ? coalesce(it->>'canale','') then errors := errors || format('post %s: canale «%s» non attivo', i, it->>'canale'); end if;
    if coalesce(it->>'stile','') not in ('grafico','scritta') then errors := errors || format('post %s: stile deve essere grafico o scritta', i); end if;
    if length(coalesce(it->>'testo','')) not between 40 and (case when it->>'canale' = 'instagram' then 2000 else 1500 end) then errors := errors || format('post %s: testo tra 40 e 1500 caratteri (2000 su Instagram)', i); end if;
    if it->>'stile' = 'grafico' and (length(coalesce(it->>'immagine_prompt','')) < 20 or length(coalesce(it->>'titolo_immagine','')) not between 3 and 90) then
      errors := errors || format('post %s: il grafico vuole immagine_prompt e titolo_immagine (max 90)', i); end if;
    if it->>'stile' = 'scritta' and length(coalesce(it->>'frase','')) not between 20 and 220 then errors := errors || format('post %s: la scritta vuole una frase tra 20 e 220 caratteri', i); end if;
    if coalesce(it->>'testo','') ~* 'https?://' then errors := errors || format('post %s: niente link nel testo', i); end if;
    bad := nocanty_private.has_banned(concat_ws(' ', it->>'testo', it->>'frase', it->>'titolo_immagine'), banned);
    if bad is not null then errors := errors || format('post %s: parola vietata «%s»', i, bad); end if;
    begin t := (it->>'programmato_il')::timestamptz; exception when others then t := null; end;
    if t is null then errors := errors || format('post %s: programmato_il mancante', i);
    else
      d := (t at time zone 'Europe/Zurich')::date; hhmm := to_char(t at time zone 'Europe/Zurich', 'HH24:MI');
      if d < (w->>'inizio')::date or d > (w->>'fine')::date then errors := errors || format('post %s: fuori dalla settimana %s–%s', i, w->>'inizio', w->>'fine'); end if;
      ok_slot := coalesce((plan->(it->>'canale')->(extract(isodow from d)::text)) ? (hhmm || case when aud = 'academy' then '|academy' else '' end), false);
      if (m->'audiences'->aud->>'decide') = 'io' and not ok_slot then
        errors := errors || format('post %s: %s alle %s su %s non è un orario del calendario per %s', i, d, hhmm, it->>'canale', aud); end if;
      if exists (select 1 from public.social_posts s where s.channel = it->>'canale' and s.scheduled_at = t and s.status in ('needs_approval','scheduled')) then
        errors := errors || format('post %s: c''è già un post su %s alle %s del %s', i, it->>'canale', hhmm, d); end if;
      slots := slots || jsonb_build_object('t', t, 'aud', aud, 'canale', it->>'canale');
    end if;
    n_post := n_post + 1;
  end loop;
  -- Regola tra i due pubblici: mai a meno di 2 ore (anche con i post già in calendario).
  if exists (
    select 1 from (
      select (x->>'t')::timestamptz t, x->>'aud' aud from jsonb_array_elements(slots) x
      union all select scheduled_at, audience from public.social_posts where status in ('needs_approval','scheduled') and scheduled_at >= now()
    ) a join (
      select (x->>'t')::timestamptz t, x->>'aud' aud from jsonb_array_elements(slots) x
    ) b on a.aud <> b.aud and abs(extract(epoch from a.t - b.t)) < 7200) then
    errors := errors || 'regola dei due pubblici: un post Imprenditori e uno Academy a meno di 2 ore'::text;
  end if;

  if array_length(errors, 1) > 0 then return jsonb_build_object('ok', false, 'errori', to_jsonb(errors)); end if;

  -- Tutto in regola: entra da approvare, con la scadenza del giro.
  insert into nocanty_private.marketing_items(week, kind, channel, audience, title, excerpt, body, extra, scheduled_at, approve_by)
  select w->>'settimana', 'article', 'blog', coalesce(x->>'pubblico','imprenditori'), x->>'titolo', x->>'estratto', x->>'contenuto',
    jsonb_build_object('topic', coalesce(nullif(x->>'argomento',''), 'idee-imprenditoriali'), 'title_en', x->>'titolo_en', 'excerpt_en', x->>'estratto_en', 'body_en', x->>'contenuto_en', 'source', 'compito'),
    (x->>'programmato_il')::timestamptz, (w->>'scadenza_approvazione')::timestamptz
  from jsonb_array_elements(coalesce(p->'articoli','[]'::jsonb)) x;
  insert into nocanty_private.marketing_items(week, kind, channel, audience, title, excerpt, body, extra, scheduled_at, approve_by)
  select w->>'settimana', 'newsletter', 'email', coalesce(x->>'pubblico','imprenditori'), x->>'oggetto', coalesce(x->>'anteprima',''), x->>'contenuto',
    jsonb_build_object('subject_en', x->>'oggetto_en', 'body_en', x->>'contenuto_en', 'source', 'compito'),
    (x->>'programmato_il')::timestamptz, (w->>'scadenza_approvazione')::timestamptz
  from jsonb_array_elements(coalesce(p->'newsletter','[]'::jsonb)) x;
  insert into public.social_posts(kind, channel, audience, body, link, image_url, image_spec, scheduled_at, status, approve_by)
  select x->>'stile', x->>'canale', coalesce(x->>'pubblico','imprenditori'),
    btrim(case when x->>'stile' = 'scritta' then x->>'frase' || E'\n\n' else '' end || (x->>'testo')) || E'\n\n#nocanty',
    coalesce(nullif(x->>'link',''), 'https://www.nocanty.com'), null,
    jsonb_build_object('stile', x->>'stile', 'titolo_immagine', x->>'titolo_immagine', 'immagine_prompt', x->>'immagine_prompt', 'frase', x->>'frase', 'sfondo_prompt', x->>'sfondo_prompt'),
    (x->>'programmato_il')::timestamptz, 'needs_approval', (w->>'scadenza_approvazione')::timestamptz
  from jsonb_array_elements(coalesce(p->'post','[]'::jsonb)) x;
  update nocanty_private.settings set value = value || jsonb_build_object('last_week', w->>'settimana', 'week_source', 'compito', 'run_requested', false,
      'last_compito', jsonb_build_object('quando', now(), 'articoli', n_art, 'newsletter', n_news, 'post', n_post, 'riepilogo', left(coalesce(p->>'riepilogo',''), 3000)))
  where key = 'marketing';
  return jsonb_build_object('ok', true, 'settimana', w->>'settimana', 'articoli', n_art, 'newsletter', n_news, 'post', n_post,
    'scadenza_approvazione', w->>'scadenza_approvazione');
end $$;

-- Il giro con l'API (riserva) segna da dove arriva la settimana.
create or replace function public.nocanty_private_add_marketing_items(p_week text, p_items jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into nocanty_private.marketing_items(week, kind, channel, audience, title, excerpt, body, extra, scheduled_at, approve_by)
  select p_week, i->>'kind', i->>'channel', coalesce(i->>'audience','imprenditori'), coalesce(i->>'title',''),
         coalesce(i->>'excerpt',''), coalesce(i->>'body',''), coalesce(i->'extra','{}'::jsonb),
         (i->>'scheduled_at')::timestamptz, nullif(i->>'approve_by','')::timestamptz
  from jsonb_array_elements(p_items) i;
  get diagnostics n = row_count;
  update nocanty_private.settings set value = value || jsonb_build_object('last_week', p_week, 'run_requested', false, 'week_source', 'api') where key = 'marketing';
  return n;
end $$;

-- Regole per i contenuti, dal pannello.
create or replace function public.nocanty_private_save_marketing_rules(p_lines jsonb, p_banned jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  if jsonb_typeof(p_banned) <> 'array' or jsonb_typeof(p_lines) <> 'object' then raise exception 'Valori non validi' using errcode = '22023'; end if;
  update nocanty_private.settings set value = value || jsonb_build_object(
      'linee', jsonb_build_object('imprenditori', left(coalesce(p_lines->>'imprenditori',''), 6000), 'academy', left(coalesce(p_lines->>'academy',''), 6000)),
      'parole_vietate', (select coalesce(jsonb_agg(distinct lower(btrim(x))), '[]'::jsonb) from jsonb_array_elements_text(p_banned) x where btrim(x) <> '')),
    updated_at = now()
  where key = 'marketing' returning value into v;
  return jsonb_build_object('linee', v->'linee', 'parole_vietate', v->'parole_vietate');
end $$;

revoke all on function public.nocanty_private_bozze_contesto() from public, anon, authenticated;
revoke all on function public.nocanty_private_bozze_invia(jsonb) from public, anon, authenticated;
grant execute on function public.nocanty_private_bozze_contesto() to service_role;
grant execute on function public.nocanty_private_bozze_invia(jsonb) to service_role;
revoke all on function public.nocanty_private_save_marketing_rules(jsonb, jsonb) from public, anon;
grant execute on function public.nocanty_private_save_marketing_rules(jsonb, jsonb) to authenticated;
revoke all on function nocanty_private.next_cycle(timestamptz) from public;
