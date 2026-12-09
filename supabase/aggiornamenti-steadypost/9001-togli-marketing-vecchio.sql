-- Il marketing di Nocanty ora è in SteadyPost (app.steadypost.ch, spazio Nocanty).
-- Qui: copia di sicurezza delle tabelle mkt_ nello schema backup_marketing_20261209, poi si tolgono tabelle, viste, funzioni e giri programmati.
begin;

create schema if not exists backup_marketing_20261209;
revoke all on schema backup_marketing_20261209 from public, anon, authenticated;
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'mkt\_%' loop
    execute format('create table if not exists backup_marketing_20261209.%I as table public.%I', t, t);
  end loop;
end $$;

-- Giri programmati del vecchio motore
do $$ declare j text; begin
  for j in select jobname from cron.job where jobname like 'mkt-%' or jobname in ('nocanty-marketing-giro', 'nocanty-controlli-siti') loop
    perform cron.unschedule(j);
  end loop;
end $$;

-- Trigger del vecchio Team su auth.users: si toglie; se non si può, la funzione diventa vuota e resta solo lei
do $$ begin
  begin
    drop trigger if exists mkt_staff_da_invito on auth.users;
    drop trigger if exists mkt_staff_da_invito_conferma on auth.users;
  exception when others then
    create or replace function public.mkt_staff_da_invito() returns trigger language plpgsql security definer set search_path = public as $f$ begin return new; end $f$;
  end;
end $$;

-- Viste, tabelle e funzioni del marketing
do $$ declare r record; begin
  for r in select viewname from pg_views where schemaname = 'public' and viewname like 'mkt\_%' loop
    execute format('drop view if exists public.%I cascade', r.viewname);
  end loop;
  for r in select tablename from pg_tables where schemaname = 'public' and tablename like 'mkt\_%' loop
    execute format('drop table if exists public.%I cascade', r.tablename);
  end loop;
  for r in select p.oid::regprocedure as f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'mkt\_%'
             and not exists (select 1 from pg_trigger t where t.tgfoid = p.oid) loop
    execute format('drop function if exists %s cascade', r.f);
  end loop;
end $$;

commit;

select json_build_object(
  'copie', (select count(*) from pg_tables where schemaname = 'backup_marketing_20261209'),
  'tabelle_mkt_rimaste', (select count(*) from pg_tables where schemaname = 'public' and tablename like 'mkt\_%'),
  'funzioni_mkt_rimaste', (select json_agg(proname) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'mkt\_%'),
  'giri', (select json_agg(jobname) from cron.job)) as esito;
