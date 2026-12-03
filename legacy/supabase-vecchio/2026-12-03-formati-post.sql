alter table public.social_posts drop constraint if exists social_posts_kind_check;
alter table public.social_posts add constraint social_posts_kind_check
  check (kind in ('articolo','grafico','scritta','volto','carosello'));
create or replace function public.nocanty_private_face_photos()
returns jsonb language sql stable security definer set search_path = '' as $$ select nocanty_private.face_photos() $$;
revoke all on function public.nocanty_private_face_photos() from public, anon, authenticated;
grant execute on function public.nocanty_private_face_photos() to service_role;
update nocanty_private.settings set value = value || jsonb_build_object('immagini', coalesce(value->>'immagini', 'unsplash'),
  'formati', jsonb_build_object(
   'facebook', jsonb_build_object('percentuali', jsonb_build_object('metafora_frase',35,'metafora_muta',15,'bianco_nero',15,'volto',10,'carosello',10,'scritta',15),
     'max_caratteri', 600, 'hashtag_n', 3, 'hashtag_fissi', '["#nocanty"]'::jsonb, 'emoji', 'poche', 'invito', 'Presenta la tua idea: il link è nel post.'),
   'instagram', jsonb_build_object('percentuali', jsonb_build_object('metafora_frase',30,'metafora_muta',15,'bianco_nero',15,'volto',10,'carosello',20,'scritta',10),
     'max_caratteri', 900, 'hashtag_n', 8, 'hashtag_fissi', '["#nocanty","#imprenditori"]'::jsonb, 'emoji', 'poche', 'invito', 'Il link per presentare la tua idea è nella bio.'),
   'linkedin', jsonb_build_object('percentuali', jsonb_build_object('metafora_frase',35,'metafora_muta',15,'bianco_nero',10,'volto',20,'carosello',20,'scritta',0),
     'max_caratteri', 1300, 'hashtag_n', 3, 'hashtag_fissi', '["#nocanty"]'::jsonb, 'emoji', 'nessuna', 'invito', 'Se hai un''idea da valutare, scrivimi.')))
where key = 'marketing';
create or replace function public.nocanty_private_save_marketing_images(p_mode text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  if p_mode not in ('unsplash','chatgpt') then raise exception 'Valore non valido' using errcode = '22023'; end if;
  update nocanty_private.settings set value = value || jsonb_build_object('immagini', p_mode), updated_at = now() where key = 'marketing' returning value into v;
  return jsonb_build_object('immagini', v->>'immagini');
end $$;
revoke all on function public.nocanty_private_save_marketing_images(text) from public, anon;
grant execute on function public.nocanty_private_save_marketing_images(text) to authenticated;
create or replace function public.nocanty_private_bozze_invia(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m jsonb; w jsonb; banned jsonb; errors text[] := '{}'; it jsonb; i int := 0; t timestamptz; d date; hhmm text; aud text;
  bad text; slots jsonb; channels jsonb; plan jsonb; fmt jsonb; maxlen int; faces int; st text; n_art int := 0; n_news int := 0; n_post int := 0; ok_slot boolean;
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
  faces := jsonb_array_length(nocanty_private.face_photos());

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
    st := coalesce(it->>'stile','');
    fmt := coalesce(m->'formati'->(it->>'canale'), '{}'::jsonb);
    maxlen := coalesce((fmt->>'max_caratteri')::int, case when it->>'canale' = 'instagram' then 2000 else 1500 end);
    if st not in ('grafico','scritta','volto','carosello') then
      errors := errors || format('post %s: stile deve essere grafico, scritta, volto o carosello', i); end if;
    if length(coalesce(it->>'testo','')) not between 40 and maxlen then errors := errors || format('post %s: testo tra 40 e %s caratteri su %s', i, maxlen, it->>'canale'); end if;
    if (select count(*) from regexp_matches(coalesce(it->>'testo',''), '#[[:alnum:]_]+', 'g')) > coalesce((fmt->>'hashtag_n')::int, 5) + 2 then
      errors := errors || format('post %s: troppi hashtag (al massimo %s)', i, coalesce((fmt->>'hashtag_n')::int, 5)); end if;
    if st = 'grafico' and coalesce(it->>'variante','frase') not in ('frase','muta','bn') then errors := errors || format('post %s: variante del grafico: frase, muta o bn', i); end if;
    if st = 'grafico' and length(coalesce(it->>'foto_cerca','')) < 8 then errors := errors || format('post %s: il grafico vuole foto_cerca (3–8 parole in inglese)', i); end if;
    if st = 'grafico' and coalesce(it->>'variante','frase') <> 'muta' and length(coalesce(it->>'titolo_immagine', it->>'frase','')) not between 10 and 120 then
      errors := errors || format('post %s: la frase sull''immagine (titolo_immagine) va da 10 a 120 caratteri', i); end if;
    if st = 'scritta' and length(coalesce(it->>'frase','')) not between 20 and 220 then errors := errors || format('post %s: la scritta vuole una frase tra 20 e 220 caratteri', i); end if;
    if st = 'volto' and length(coalesce(it->>'frase','')) not between 20 and 160 then errors := errors || format('post %s: il volto vuole una frase tra 20 e 160 caratteri', i); end if;
    if st = 'volto' and faces = 0 then errors := errors || format('post %s: non ci sono foto di Antonio caricate, usa un altro modello', i); end if;
    if st = 'carosello' and (jsonb_typeof(it->'slide') <> 'array' or jsonb_array_length(it->'slide') not between 4 and 6
        or exists (select 1 from jsonb_array_elements(it->'slide') s where length(coalesce(s->>'titolo','')) not between 3 and 90 or length(coalesce(s->>'testo','')) > 200 or length(coalesce(s->>'foto_cerca','')) < 8)) then
      errors := errors || format('post %s: il carosello vuole da 4 a 6 slide {titolo (max 90), testo (max 200), foto_cerca}', i); end if;
    if coalesce(it->>'testo','') ~* 'https?://' then errors := errors || format('post %s: niente link nel testo', i); end if;
    bad := nocanty_private.has_banned(concat_ws(' ', it->>'testo', it->>'frase', it->>'titolo_immagine', (it->'slide')::text), banned);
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
    btrim(case when x->>'stile' in ('scritta','volto') then x->>'frase' || E'\n\n' else '' end || (x->>'testo')) || case when (x->>'testo') ilike '%#nocanty%' then '' else E'\n\n#nocanty' end,
    coalesce(nullif(x->>'link',''), 'https://www.nocanty.com'), null,
    jsonb_build_object('stile', x->>'stile', 'titolo_immagine', x->>'titolo_immagine', 'immagine_prompt', x->>'immagine_prompt', 'frase', x->>'frase', 'sfondo_prompt', x->>'sfondo_prompt', 'slide', x->'slide', 'variante', coalesce(x->>'variante','frase'), 'foto_cerca', x->>'foto_cerca', 'sfondo_cerca', x->>'sfondo_cerca', 'tono', x->>'tono'),
    (x->>'programmato_il')::timestamptz, 'needs_approval', (w->>'scadenza_approvazione')::timestamptz
  from jsonb_array_elements(coalesce(p->'post','[]'::jsonb)) x;
  update nocanty_private.settings set value = value || jsonb_build_object('last_week', w->>'settimana', 'week_source', 'compito', 'run_requested', false,
      'last_compito', jsonb_build_object('quando', now(), 'articoli', n_art, 'newsletter', n_news, 'post', n_post, 'riepilogo', left(coalesce(p->>'riepilogo',''), 3000)))
  where key = 'marketing';
  return jsonb_build_object('ok', true, 'settimana', w->>'settimana', 'articoli', n_art, 'newsletter', n_news, 'post', n_post,
    'scadenza_approvazione', w->>'scadenza_approvazione');
end $$;
