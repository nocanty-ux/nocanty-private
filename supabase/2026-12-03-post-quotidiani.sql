-- Post quotidiani sui social (uno grafico la mattina, uno di sola scritta la sera), impostabili da Marketing.
alter table public.social_posts alter column blog_post_id drop not null;
alter table public.social_posts add column if not exists kind text not null default 'articolo'
  check (kind in ('articolo', 'grafico', 'scritta'));
create index if not exists social_posts_kind_day_idx on public.social_posts (kind, scheduled_at);

update nocanty_private.settings set value = value || jsonb_build_object('social_daily', jsonb_build_object(
  'enabled', true, 'channels', jsonb_build_array('facebook'), 'auto_publish', true,
  'graphic', jsonb_build_object('per_day', 1, 'time', '07:30'),
  'text', jsonb_build_object('per_day', 1, 'time', '18:30')))
where key = 'marketing' and not (value ? 'social_daily');

create or replace function public.nocanty_private_save_social_daily(p_value jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v jsonb; ch text;
begin
  if not nocanty_private.is_admin() then raise exception 'Permesso richiesto' using errcode = '42501'; end if;
  if jsonb_typeof(p_value->'channels') <> 'array' then raise exception 'Canali non validi' using errcode = '22023'; end if;
  for ch in select jsonb_array_elements_text(p_value->'channels') loop
    if ch not in ('facebook','instagram','linkedin','x','tiktok') then raise exception 'Canale sconosciuto' using errcode = '22023'; end if;
  end loop;
  if coalesce((p_value->'graphic'->>'per_day')::int, -1) not between 0 and 3
     or coalesce((p_value->'text'->>'per_day')::int, -1) not between 0 and 3
     or coalesce(p_value->'graphic'->>'time', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or coalesce(p_value->'text'->>'time', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Valori non validi: da 0 a 3 post, orario hh:mm' using errcode = '22023'; end if;
  update nocanty_private.settings set value = value || jsonb_build_object('social_daily', jsonb_build_object(
      'enabled', coalesce((p_value->>'enabled')::boolean, true), 'channels', p_value->'channels',
      'auto_publish', coalesce((p_value->>'auto_publish')::boolean, true),
      'graphic', jsonb_build_object('per_day', (p_value->'graphic'->>'per_day')::int, 'time', p_value->'graphic'->>'time'),
      'text', jsonb_build_object('per_day', (p_value->'text'->>'per_day')::int, 'time', p_value->'text'->>'time'))),
    updated_at = now()
  where key = 'marketing' returning value into v;
  return v->'social_daily';
end $$;
revoke all on function public.nocanty_private_save_social_daily(jsonb) from public, anon;
grant execute on function public.nocanty_private_save_social_daily(jsonb) to authenticated;
