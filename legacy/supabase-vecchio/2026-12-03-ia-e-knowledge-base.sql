-- IA e crediti (lavori, modelli, limiti di spesa, consumi) e Knowledge Base.
-- Le impostazioni le cambia l'amministratore dall'area privata; il sito le legge con la chiave di servizio.

insert into nocanty_private.settings(key, value) values ('ai', jsonb_build_object('jobs', jsonb_build_object(
  'articoli', jsonb_build_object('label', 'Articoli e newsletter del lunedì', 'provider', 'anthropic', 'model', 'claude-sonnet-5-5', 'limit_usd', 20, 'instructions', ''),
  'social', jsonb_build_object('label', 'Post per i social', 'provider', 'anthropic', 'model', 'claude-sonnet-5-5', 'limit_usd', 5, 'instructions', ''),
  'immagini', jsonb_build_object('label', 'Immagini degli articoli', 'provider', 'openai', 'model', 'gpt-image-1.5', 'limit_usd', 5,
    'instructions', 'Fotografia realistica in stile editoriale, luce naturale e toni caldi, nessun testo o logo nell''immagine, nessuna persona riconoscibile.')
))) on conflict (key) do nothing;

create table if not exists nocanty_private.ai_usage (
  id bigint generated always as identity primary key,
  job text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(10,4) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_month_idx on nocanty_private.ai_usage (created_at);
alter table nocanty_private.ai_usage enable row level security;

create table if not exists nocanty_private.kb_sources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  content text not null default '' check (char_length(content) <= 400000),
  active boolean not null default true,
  jobs text[] not null default array['articoli','social'],
  updated_at timestamptz not null default now()
);
alter table nocanty_private.kb_sources enable row level security;

-- Prezzi in dollari per milione di token (input, output), dalle pagine prezzi ufficiali.
create or replace function nocanty_private.ai_price(p_model text, p_input integer, p_output integer)
returns numeric language sql immutable set search_path to '' as $$
  select round((coalesce(p_input,0) * case p_model
      when 'claude-opus-5-5' then 4 when 'claude-sonnet-5-5' then 2 when 'claude-haiku-5-5' then 0.1
      when 'gpt-image-1.5' then 5 else 5 end
    + coalesce(p_output,0) * case p_model
      when 'claude-opus-5-5' then 20 when 'claude-sonnet-5-5' then 10 when 'claude-haiku-5-5' then 0.5
      when 'gpt-image-1.5' then 32 else 20 end) / 1000000.0, 4)
$$;

create or replace function nocanty_private.ai_spent(p_job text)
returns numeric language sql stable security definer set search_path to '' as $$
  select coalesce(sum(cost_usd), 0) from nocanty_private.ai_usage
  where job = p_job and created_at >= date_trunc('month', now() at time zone 'Europe/Zurich') at time zone 'Europe/Zurich'
$$;

/* ---------- Per l'area privata (solo amministratore) ---------- */
create or replace function public.nocanty_private_ai_settings()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v jsonb; v_job text; spent jsonb := '{}';
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  select value into v from nocanty_private.settings where key = 'ai';
  for v_job in select jsonb_object_keys(v->'jobs') loop
    spent := spent || jsonb_build_object(v_job, nocanty_private.ai_spent(v_job));
  end loop;
  return jsonb_build_object('jobs', v->'jobs', 'spent', spent,
    'history', coalesce((select jsonb_agg(jsonb_build_object('month', m, 'job', j, 'cost', c, 'calls', n) order by m desc, j)
      from (select to_char(date_trunc('month', u.created_at at time zone 'Europe/Zurich'), 'YYYY-MM') m, u.job j, sum(u.cost_usd) c, count(*) n
            from nocanty_private.ai_usage u group by 1, 2) h), '[]'::jsonb));
end $$;

create or replace function public.nocanty_private_save_ai_job(p_job text, p_model text, p_limit numeric, p_instructions text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v jsonb;
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  if p_job not in ('articoli','social','immagini') then raise exception 'Lavoro sconosciuto' using errcode = '22023'; end if;
  if (p_job = 'immagini' and p_model not in ('gpt-image-1.5'))
     or (p_job <> 'immagini' and p_model not in ('claude-opus-5-5','claude-sonnet-5-5','claude-haiku-5-5')) then
    raise exception 'Modello non valido per questo lavoro' using errcode = '22023'; end if;
  if p_limit is null or p_limit < 0 or p_limit > 1000 then raise exception 'Limite tra 0 e 1000 dollari' using errcode = '22023'; end if;
  if char_length(coalesce(p_instructions,'')) > 4000 then raise exception 'Istruzioni troppo lunghe' using errcode = '22023'; end if;
  update nocanty_private.settings set value = jsonb_set(value, array['jobs', p_job],
      (value->'jobs'->p_job) || jsonb_build_object('model', p_model, 'limit_usd', p_limit, 'instructions', coalesce(p_instructions,''))),
    updated_at = now()
  where key = 'ai' returning value into v;
  return v->'jobs'->p_job;
end $$;

create or replace function public.nocanty_private_kb_list()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'content', content, 'active', active, 'jobs', jobs,
    'updated_at', updated_at) order by title) from nocanty_private.kb_sources), '[]'::jsonb);
end $$;

create or replace function public.nocanty_private_kb_save(p_id uuid, p_title text, p_content text, p_active boolean, p_jobs text[])
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_id uuid;
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_title,''))) = 0 then raise exception 'Serve un titolo' using errcode = '22023'; end if;
  if not (coalesce(p_jobs, '{}') <@ array['articoli','social']) then raise exception 'Lavoro sconosciuto' using errcode = '22023'; end if;
  if p_id is null then
    insert into nocanty_private.kb_sources(title, content, active, jobs) values (btrim(p_title), coalesce(p_content,''), coalesce(p_active,true), coalesce(p_jobs,'{}')) returning id into v_id;
  else
    update nocanty_private.kb_sources set title = btrim(p_title), content = coalesce(p_content,''), active = coalesce(p_active,true),
      jobs = coalesce(p_jobs,'{}'), updated_at = now() where id = p_id returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.nocanty_private_kb_delete(p_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  delete from nocanty_private.kb_sources where id = p_id;
end $$;

/* ---------- Per il server del sito (solo chiave di servizio) ---------- */
create or replace function public.nocanty_private_ai_job(p_job text)
returns jsonb language sql stable security definer set search_path to '' as $$
  select (s.value->'jobs'->p_job) || jsonb_build_object(
    'spent_usd', nocanty_private.ai_spent(p_job),
    'allowed', nocanty_private.ai_spent(p_job) < coalesce((s.value->'jobs'->p_job->>'limit_usd')::numeric, 0),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('title', k.title, 'content', k.content) order by k.title)
       from nocanty_private.kb_sources k where k.active and p_job = any(k.jobs) and k.content <> ''), '[]'::jsonb))
  from nocanty_private.settings s where s.key = 'ai'
$$;

create or replace function public.nocanty_private_log_ai(p_job text, p_model text, p_input integer, p_output integer)
returns numeric language sql security definer set search_path to '' as $$
  insert into nocanty_private.ai_usage(job, model, input_tokens, output_tokens, cost_usd)
  values (p_job, p_model, coalesce(p_input,0), coalesce(p_output,0), nocanty_private.ai_price(p_model, p_input, p_output))
  returning cost_usd
$$;

revoke all on function public.nocanty_private_ai_settings(), public.nocanty_private_save_ai_job(text,text,numeric,text),
  public.nocanty_private_kb_list(), public.nocanty_private_kb_save(uuid,text,text,boolean,text[]), public.nocanty_private_kb_delete(uuid)
  from public, anon;
grant execute on function public.nocanty_private_ai_settings(), public.nocanty_private_save_ai_job(text,text,numeric,text),
  public.nocanty_private_kb_list(), public.nocanty_private_kb_save(uuid,text,text,boolean,text[]), public.nocanty_private_kb_delete(uuid)
  to authenticated;
revoke all on function public.nocanty_private_ai_job(text), public.nocanty_private_log_ai(text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.nocanty_private_ai_job(text), public.nocanty_private_log_ai(text,text,integer,integer) to service_role;
revoke all on function nocanty_private.ai_spent(text) from public, anon, authenticated;

-- Copertine generate dall'IA: archivio pubblico in sola lettura, scrive solo il server.
insert into storage.buckets (id, name, public) values ('blog-covers', 'blog-covers', true) on conflict (id) do nothing;
