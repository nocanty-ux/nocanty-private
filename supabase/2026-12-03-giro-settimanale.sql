-- Giro settimanale del marketing (deciso il 3 dicembre 2026):
-- l'IA prepara articoli, newsletter e post il venerdì, Antonio approva entro la domenica, si esce dal lunedì.
-- Giorni e orari si cambiano da Marketing. Ciò che non è approvato entro la scadenza non esce (stato «expired»).

alter table public.social_posts add column if not exists approve_by timestamptz;
alter table nocanty_private.marketing_items add column if not exists approve_by timestamptz;

alter table public.social_posts drop constraint if exists social_posts_status_check;
alter table public.social_posts add constraint social_posts_status_check
  check (status in ('needs_approval','scheduled','publishing','published','error','expired'));
alter table nocanty_private.marketing_items drop constraint if exists marketing_items_status_check;
alter table nocanty_private.marketing_items add constraint marketing_items_status_check
  check (status in ('waiting','approved','discarded','sent','failed','expired'));

-- Giorni: 1 = lunedì … 7 = domenica.
update nocanty_private.settings
set value = value || jsonb_build_object('cycle', coalesce(value->'cycle',
  '{"prepare_day":5,"prepare_time":"09:00","approve_day":7,"approve_time":"23:59","start_day":1}'::jsonb))
where key = 'marketing';

create or replace function public.nocanty_private_save_marketing_cycle(p_value jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  if coalesce((p_value->>'prepare_day')::int, 0) not between 1 and 7
     or coalesce((p_value->>'approve_day')::int, 0) not between 1 and 7
     or coalesce((p_value->>'start_day')::int, 0) not between 1 and 7
     or coalesce(p_value->>'prepare_time', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or coalesce(p_value->>'approve_time', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Valori non validi: giorni da lunedì a domenica, orari hh:mm' using errcode = '22023';
  end if;
  update nocanty_private.settings set value = value || jsonb_build_object('cycle', jsonb_build_object(
      'prepare_day', (p_value->>'prepare_day')::int, 'prepare_time', p_value->>'prepare_time',
      'approve_day', (p_value->>'approve_day')::int, 'approve_time', p_value->>'approve_time',
      'start_day', (p_value->>'start_day')::int)), updated_at = now()
  where key = 'marketing' returning value into v;
  return v->'cycle';
end $$;
revoke all on function public.nocanty_private_save_marketing_cycle(jsonb) from public, anon;
grant execute on function public.nocanty_private_save_marketing_cycle(jsonb) to authenticated;

-- Scadenza: ciò che non è approvato in tempo non esce più.
create or replace function public.nocanty_private_expire_unapproved()
returns integer language plpgsql security definer set search_path = '' as $$
declare a integer; b integer;
begin
  update public.social_posts set status = 'expired'
  where status = 'needs_approval' and approve_by is not null and approve_by < now();
  get diagnostics a = row_count;
  update nocanty_private.marketing_items set status = 'expired'
  where status = 'waiting' and approve_by is not null and approve_by < now();
  get diagnostics b = row_count;
  return a + b;
end $$;
revoke all on function public.nocanty_private_expire_unapproved() from public, anon, authenticated;
grant execute on function public.nocanty_private_expire_unapproved() to service_role;

-- I contenuti del giro portano la loro scadenza.
create or replace function public.nocanty_private_add_marketing_items(p_week text, p_items jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into nocanty_private.marketing_items(week, kind, channel, audience, title, excerpt, body, extra, scheduled_at, approve_by)
  select p_week, i->>'kind', i->>'channel', coalesce(i->>'audience','Imprenditori'), coalesce(i->>'title',''),
         coalesce(i->>'excerpt',''), coalesce(i->>'body',''), coalesce(i->'extra','{}'::jsonb),
         (i->>'scheduled_at')::timestamptz, nullif(i->>'approve_by','')::timestamptz
  from jsonb_array_elements(p_items) i;
  get diagnostics n = row_count;
  update nocanty_private.settings set value = value || jsonb_build_object('last_week', p_week, 'run_requested', false) where key = 'marketing';
  return n;
end $$;
