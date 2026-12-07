-- SteadyPost 2.0.6 — correzioni sui contatti e registro delle versioni
-- C1. Rimbalzi permanenti e segnalazioni di spam fermano il contatto (lista mkt_email_bloccate):
--     solo una nuova iscrizione con doppio consenso lo riattiva
-- C2. Disiscrizione a un clic vera (la parte del database è già in mkt_newsletter_disiscrivi; qui il registro)
-- C3. Registro dei consensi mkt_consensi: solo inserimenti, nessuno lo modifica né lo cancella
-- C5. Contatti esclusi (prova, staff, tecnico): niente campagne, flussi, numeri e CRM; lo staff si esclude da solo
-- C7. Settore sensibile: l'approvazione automatica non parte
-- Registro delle versioni mkt_versioni (serve al plugin degli aggiornamenti)
-- Si può applicare più volte.

-- ── Registro delle versioni
create table if not exists public.mkt_versioni (
  versione text primary key,
  installata_il timestamptz not null default now(),
  impronta text,
  note text
);
alter table public.mkt_versioni enable row level security;
drop policy if exists mkt_versioni_leggi on public.mkt_versioni;
create policy mkt_versioni_leggi on public.mkt_versioni for select to authenticated using (public.mkt_is_staff());
grant select on public.mkt_versioni to authenticated;
grant all on public.mkt_versioni to service_role;

-- Versione installata: la più alta del registro (confronto numerico, 2.0.10 > 2.0.9)
create or replace function public.mkt_versione_attuale() returns text
language sql stable security definer set search_path = public as $$
  select versione from public.mkt_versioni
  order by string_to_array(regexp_replace(versione, '[^0-9.]', '', 'g'), '.')::int[] desc limit 1
$$;
grant execute on function public.mkt_versione_attuale() to authenticated, service_role;

-- ── C5. Contatti esclusi
alter table public.mkt_contatti add column if not exists escluso text;
alter table public.mkt_contatti add column if not exists escluso_il timestamptz;
alter table public.mkt_contatti drop constraint if exists mkt_contatti_escluso_check;
alter table public.mkt_contatti add constraint mkt_contatti_escluso_check check (escluso is null or escluso in ('prova', 'staff', 'tecnico'));
-- C3: versione del testo del consenso mostrato dal modulo del sito (la scrive mkt-sito)
alter table public.mkt_contatti add column if not exists consenso_versione text;

-- I contatti che contano: tutti tranne gli esclusi (la usano Panoramica, Risultati, Obiettivi e avvisi)
create or replace view public.mkt_contatti_veri with (security_invoker = true) as
  select * from public.mkt_contatti where escluso is null;
grant select on public.mkt_contatti_veri to authenticated, service_role;

-- ── C1. Indirizzi bloccati (rimbalzo permanente o spam)
create table if not exists public.mkt_email_bloccate (
  email text primary key,
  motivo text not null check (motivo in ('rimbalzo', 'spam')),
  dettaglio text,
  il timestamptz not null default now()
);
alter table public.mkt_email_bloccate enable row level security;
drop policy if exists mkt_email_bloccate_leggi on public.mkt_email_bloccate;
create policy mkt_email_bloccate_leggi on public.mkt_email_bloccate for select to authenticated using (public.mkt_ha_permesso('marketing'));
grant select on public.mkt_email_bloccate to authenticated;
grant all on public.mkt_email_bloccate to service_role;

-- ── C3. Registro dei consensi: lo stato di un indirizzo è l'ultima riga
create table if not exists public.mkt_consensi (
  id bigint generated always as identity primary key,
  email text not null,
  canale text not null,                -- newsletter | secondo
  dato boolean not null,               -- true = consenso dato, false = tolto
  dove text not null,                  -- modulo del sito, conferma, disiscrizione, rimbalzo, spam, pannello…
  versione_testo text,                 -- versione del testo mostrato (prima-del-registro per i consensi già esistenti)
  lingua text,
  creato_il timestamptz not null default now()
);
create index if not exists mkt_consensi_email on public.mkt_consensi (email, creato_il desc);
alter table public.mkt_consensi enable row level security;
drop policy if exists mkt_consensi_leggi on public.mkt_consensi;
create policy mkt_consensi_leggi on public.mkt_consensi for select to authenticated using (public.mkt_ha_permesso('marketing'));
revoke all on public.mkt_consensi from anon, authenticated;
grant select on public.mkt_consensi to authenticated;
grant select, insert on public.mkt_consensi to service_role;

-- Nessuno modifica o cancella il registro, nemmeno con la chiave di servizio
create or replace function public.mkt_consensi_immutabile() returns trigger
language plpgsql as $$
begin
  raise exception 'Il registro dei consensi non si modifica e non si cancella';
end $$;
drop trigger if exists mkt_consensi_immutabile on public.mkt_consensi;
create trigger mkt_consensi_immutabile before update or delete on public.mkt_consensi
  for each row execute function public.mkt_consensi_immutabile();
drop trigger if exists mkt_consensi_non_svuotare on public.mkt_consensi;
create trigger mkt_consensi_non_svuotare before truncate on public.mkt_consensi
  for each statement execute function public.mkt_consensi_immutabile();

-- Dove è successo: lo dicono le funzioni (mkt.dove), altrimenti pannello o sistema
create or replace function public.mkt_consenso_dove() returns text
language sql stable as $$
  select coalesce(nullif(current_setting('mkt.dove', true), ''), case when auth.uid() is not null then 'pannello' else 'sistema' end)
$$;

-- ── Trigger su mkt_contatti
create or replace function public.mkt_contatti_regole() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.email := lower(btrim(new.email));
  -- C5: lo staff del pannello è escluso da solo
  if new.escluso is null and exists (select 1 from public.mkt_staff where lower(email) = new.email) then
    new.escluso := 'staff';
  end if;
  if new.escluso is distinct from (case when tg_op = 'UPDATE' then old.escluso end) then
    new.escluso_il := case when new.escluso is null then null else now() end;
  end if;
  -- C1: un indirizzo bloccato non torna in newsletter da un'importazione o da un modulo:
  --     solo la conferma del doppio consenso (mkt_conferma_newsletter) lo riattiva
  if new.newsletter and (tg_op = 'INSERT' or not old.newsletter)
     and coalesce(current_setting('mkt.riattiva', true), '') <> '1'
     and exists (select 1 from public.mkt_email_bloccate where email = new.email) then
    new.newsletter := false;
  end if;
  return new;
end $$;
drop trigger if exists mkt_contatti_regole on public.mkt_contatti;
create trigger mkt_contatti_regole before insert or update on public.mkt_contatti
  for each row execute function public.mkt_contatti_regole();

-- C3: ogni cambio della newsletter lascia una riga nel registro (due disiscrizioni = una riga)
create or replace function public.mkt_contatti_consenso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' and new.newsletter) or (tg_op = 'UPDATE' and new.newsletter is distinct from old.newsletter) then
    insert into public.mkt_consensi (email, canale, dato, dove, versione_testo, lingua)
    values (new.email, 'newsletter', new.newsletter, public.mkt_consenso_dove(),
            case when new.newsletter then new.consenso_versione end, new.lingua);
  end if;
  return null;
end $$;
drop trigger if exists mkt_contatti_consenso on public.mkt_contatti;
create trigger mkt_contatti_consenso after insert or update of newsletter on public.mkt_contatti
  for each row execute function public.mkt_contatti_consenso();

-- C5: chi entra nello staff esce dai numeri anche come contatto
create or replace function public.mkt_staff_escludi_contatto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.mkt_contatti set escluso = 'staff' where email = lower(btrim(new.email)) and escluso is null;
  return null;
end $$;
drop trigger if exists mkt_staff_escludi_contatto on public.mkt_staff;
create trigger mkt_staff_escludi_contatto after insert or update of email on public.mkt_staff
  for each row execute function public.mkt_staff_escludi_contatto();
update public.mkt_contatti c set escluso = 'staff'
  where escluso is null and exists (select 1 from public.mkt_staff s where lower(s.email) = c.email);

-- C5: escludere o rimettere un contatto dal pannello (permesso Marketing)
create or replace function public.mkt_contatto_escludi(p_id uuid, p_motivo text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.mkt_ha_permesso('marketing') then raise exception 'Non hai il permesso Marketing'; end if;
  if p_motivo is not null and p_motivo not in ('prova', 'staff', 'tecnico') then raise exception 'Motivo sconosciuto'; end if;
  -- lo staff resta escluso finché è nello staff
  if p_motivo is null and exists (select 1 from public.mkt_contatti c join public.mkt_staff s on lower(s.email) = c.email where c.id = p_id) then
    raise exception 'È una persona dello staff: resta fuori dai numeri';
  end if;
  update public.mkt_contatti set escluso = p_motivo where id = p_id;
  return found;
end $$;
revoke all on function public.mkt_contatto_escludi(uuid, text) from public, anon;
grant execute on function public.mkt_contatto_escludi(uuid, text) to authenticated;

-- C1: blocca un indirizzo (dal webhook delle email). Toglie la newsletter e ferma il secondo pubblico.
create or replace function public.mkt_email_blocca(p_email text, p_motivo text, p_dettaglio text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare v text := lower(btrim(coalesce(p_email, '')));
begin
  if v = '' or p_motivo not in ('rimbalzo', 'spam') then return false; end if;
  insert into public.mkt_email_bloccate (email, motivo, dettaglio) values (v, p_motivo, left(p_dettaglio, 300))
    on conflict (email) do update set motivo = case when excluded.motivo = 'spam' then 'spam' else mkt_email_bloccate.motivo end,
      dettaglio = coalesce(excluded.dettaglio, mkt_email_bloccate.dettaglio), il = now();
  perform set_config('mkt.dove', p_motivo, true);
  update public.mkt_contatti set newsletter = false where email = v and newsletter;
  begin
    execute 'update public.mkt_contatti_secondo set stato = $2 where lower(email) = $1 and stato not in (''iscritto'', ''abbonato'', ''disiscritto'', ''rimbalzata'')'
      using v, case when p_motivo = 'spam' then 'disiscritto' else 'rimbalzata' end;
  exception when undefined_table then null;
  end;
  perform set_config('mkt.dove', '', true);
  return true;
end $$;
revoke all on function public.mkt_email_blocca(text, text, text) from public, anon, authenticated;
grant execute on function public.mkt_email_blocca(text, text, text) to service_role;

-- C1 + C5: degli indirizzi dati, quelli a cui si può mandare marketing (non bloccati, non esclusi, non dello staff)
create or replace function public.mkt_email_ammesse(p_email text[]) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct e), '{}') from unnest(p_email) x, lower(btrim(x)) e
  where not exists (select 1 from public.mkt_email_bloccate b where b.email = e)
    and not exists (select 1 from public.mkt_contatti c where c.email = e and c.escluso is not null)
    and not exists (select 1 from public.mkt_staff s where lower(s.email) = e)
$$;
revoke all on function public.mkt_email_ammesse(text[]) from public, anon, authenticated;
grant execute on function public.mkt_email_ammesse(text[]) to service_role;

-- C1: allarme se i rimbalzi della settimana superano il 2% degli invii
create or replace function public.mkt_rimbalzi_settimana() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('inviate', count(*), 'rimbalzate', count(*) filter (where stato = 'rimbalzata'),
    'percento', round(100.0 * count(*) filter (where stato = 'rimbalzata') / greatest(count(*), 1), 1))
  from public.mkt_invii_email where created_at > now() - interval '7 days'
$$;
grant execute on function public.mkt_rimbalzi_settimana() to authenticated, service_role;

-- C3: riempimento iniziale, una riga per ogni consenso già presente (solo la prima volta)
insert into public.mkt_consensi (email, canale, dato, dove, versione_testo, lingua, creato_il)
  select email, 'newsletter', true, 'prima-del-registro', 'prima-del-registro', lingua, coalesce(newsletter_consenso_il, created_at)
  from public.mkt_contatti c
  where newsletter and not exists (select 1 from public.mkt_consensi k where k.canale = 'newsletter' and k.email = c.email);

-- C3 + C1 sul secondo pubblico (aggiunta): registro e riattivazione solo con il doppio consenso
create or replace function public.mkt_secondo_consenso() returns trigger
language plpgsql security definer set search_path = public as $$
declare prima text := case when tg_op = 'UPDATE' then old.stato end;
begin
  if new.stato in ('nuovo', 'in_serie') and new.consenso_il is not null and (prima is null or prima in ('da_confermare', 'disiscritto', 'rimbalzata', 'invitato')) then
    insert into public.mkt_consensi (email, canale, dato, dove, versione_testo, lingua)
    values (lower(new.email), 'secondo', true, case when prima = 'da_confermare' then 'conferma (doppio consenso)' else public.mkt_consenso_dove() end,
            left(new.consenso_prova, 200), new.lingua);
    if prima = 'da_confermare' then delete from public.mkt_email_bloccate where email = lower(new.email); end if;
  elsif new.stato in ('disiscritto', 'rimbalzata') and prima is not null and prima not in ('disiscritto', 'rimbalzata', 'da_confermare') then
    insert into public.mkt_consensi (email, canale, dato, dove, lingua)
    values (lower(new.email), 'secondo', false, public.mkt_consenso_dove(), new.lingua);
  end if;
  return null;
end $$;
create or replace function public.mkt_secondo_riattiva() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- un rimbalzato che si iscrive di nuovo dal sito torna a «da confermare» (riparte solo dopo il clic)
  if old.stato = 'rimbalzata' and new.stato = 'rimbalzata' and new.consenso_il > old.consenso_il and new.fonte = 'sito' then
    new.stato := 'da_confermare'; new.da_confermare_il := now(); new.conferma_inviata_il := null;
  end if;
  return new;
end $$;
do $do$ begin
  if to_regclass('public.mkt_contatti_secondo') is null then return; end if;
  drop trigger if exists mkt_secondo_consenso on public.mkt_contatti_secondo;
  create trigger mkt_secondo_consenso after insert or update of stato on public.mkt_contatti_secondo
    for each row execute function public.mkt_secondo_consenso();
  drop trigger if exists mkt_secondo_riattiva on public.mkt_contatti_secondo;
  create trigger mkt_secondo_riattiva before update on public.mkt_contatti_secondo
    for each row execute function public.mkt_secondo_riattiva();
  insert into public.mkt_consensi (email, canale, dato, dove, versione_testo, lingua, creato_il)
    select lower(email), 'secondo', true, 'prima-del-registro', 'prima-del-registro', lingua, consenso_il
    from public.mkt_contatti_secondo s
    where consenso_il is not null and stato in ('nuovo', 'in_serie', 'invitato', 'iscritto', 'abbonato')
      and not exists (select 1 from public.mkt_consensi k where k.canale = 'secondo' and k.email = lower(s.email));
end $do$;

-- C1 + C3: la conferma del doppio consenso è l'unica cosa che riattiva un indirizzo bloccato
create or replace function public.mkt_conferma_newsletter(p_token text) returns boolean
language plpgsql security definer set search_path = public as $$
declare r public.mkt_contatti;
begin
  select * into r from public.mkt_contatti where newsletter_token = p_token;
  if not found then return false; end if;
  if r.newsletter then return true; end if; -- già confermata (secondo clic)
  if r.newsletter_da_confermare_il is null or r.newsletter_da_confermare_il < now() - interval '30 days' then return false; end if;
  perform set_config('mkt.riattiva', '1', true);
  perform set_config('mkt.dove', 'conferma (doppio consenso)', true);
  delete from public.mkt_email_bloccate where email = r.email;
  update public.mkt_contatti set newsletter = true, newsletter_consenso_il = now(),
    liste = coalesce(liste_da_confermare, liste), newsletter_da_confermare_il = null, liste_da_confermare = null
  where id = r.id;
  perform set_config('mkt.riattiva', '', true);
  perform set_config('mkt.dove', '', true);
  return true;
end $$;
revoke all on function public.mkt_conferma_newsletter(text) from public, anon, authenticated;
grant execute on function public.mkt_conferma_newsletter(text) to service_role;

-- C2 + C3: disiscrizione (link nel piede o clic «Annulla iscrizione» del programma di posta)
create or replace function public.mkt_newsletter_disiscrivi(p_token text) returns boolean
language plpgsql security definer set search_path = public as $$
declare m int := 0; k int := 0;
begin
  if length(coalesce(p_token, '')) <> 64 then return false; end if;
  perform set_config('mkt.dove', 'disiscrizione', true);
  -- il registro tiene la data del consenso: qui si toglie solo la newsletter (una seconda disiscrizione non cambia niente)
  update public.mkt_contatti set newsletter = false where newsletter_token = p_token and newsletter;
  get diagnostics m = row_count;
  if m = 0 then select count(*) into m from public.mkt_contatti where newsletter_token = p_token; end if;
  begin
    execute 'update public.mkt_contatti_secondo set stato = ''disiscritto'' where token = $1 and stato not in (''iscritto'', ''abbonato'', ''disiscritto'')' using p_token;
    get diagnostics k = row_count;
    if k = 0 then execute 'select count(*) from public.mkt_contatti_secondo where token = $1' into k using p_token; end if;
  exception when undefined_table then k := 0;
  end;
  perform set_config('mkt.dove', '', true);
  return m + k > 0;
end $$;
grant execute on function public.mkt_newsletter_disiscrivi(text) to anon, authenticated;

-- C7: settore sensibile (salute, legale, finanza): l'approvazione automatica resta spenta
insert into public.mkt_impostazioni (chiave, valore, aggiornato_il) values ('settore_sensibile', 'no', now()) on conflict do nothing;
update public.mkt_impostazioni set valore = 'no' where chiave = 'approvazione_automatica'
  and coalesce((select valore from public.mkt_impostazioni where chiave = 'settore_sensibile'), 'no') = 'si';

-- C5: i numeri contano solo i contatti veri (esclusi fuori): stesse funzioni, mkt_contatti → mkt_contatti_veri
CREATE OR REPLACE FUNCTION public.mkt_avvisi() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
-- Segnali in alto a destra: obiettivo = traguardi e novità; triangolo = da fare entro 48 ore; megafono = da fare entro 24 ore (o guasti)
declare fare jsonb := '[]'; urg jsonb := '[]'; nov jsonb := '[]'; n int; v_tot int; soglia int; r record; v_voce jsonb;
begin
  if not public.mkt_ha_permesso('marketing') then return jsonb_build_object('da_fare', fare, 'urgenti', urg, 'novita', nov); end if;
  begin
    for r in
      select * from (
        select distinct on (coalesce(gruppo_id, id)) 'Articolo' cosa, titolo txt, programmato_il q, '/dashboard/admin/blog/' || id link from mkt_articoli_blog where stato = 'da_approvare' and programmato_il < now() + interval '48 hours'
        union all select 'Post ' || initcap(canale), left(regexp_replace(testo, '\s+', ' ', 'g'), 60), programmato_il,
          '/dashboard/admin/marketing/' || case when pubblico = 'secondo' then 'secondo/' else '' end || 'social?post=' || id
          from mkt_post_social where stato = 'da_approvare' and programmato_il < now() + interval '48 hours'
        union all select 'Newsletter', titolo, programmata_il,
          case when destinatari = 'contatti_secondo' then '/dashboard/admin/marketing/secondo/newsletter' else '/dashboard/admin/marketing/email/' || id end
          from mkt_campagne_email where stato = 'da_approvare' and programmata_il < now() + interval '48 hours'
        union all select 'Post per i gruppi', left(regexp_replace(testo, '\s+', ' ', 'g'), 60), dal, '/dashboard/admin/marketing/gruppi' from mkt_post_gruppi where stato = 'da_approvare' and dal < now() + interval '48 hours'
      ) x order by q limit 40
    loop
      v_voce := jsonb_build_object('tipo', 'approva', 'testo', r.cosa || ' da approvare, esce ' ||
        case when r.q < now() then 'adesso (orario passato)' else to_char(r.q at time zone 'Europe/Zurich', 'DD/MM "alle" HH24:MI') end || ': ' || coalesce(r.txt, ''),
        'link', r.link, 'quando', r.q);
      if r.q < now() + interval '24 hours' then urg := urg || v_voce; else fare := fare || v_voce; end if;
    end loop;
  exception when others then null; end;
  begin
    select count(*) into n from mkt_post_gruppi p join mkt_gruppi_community g on g.id = p.gruppo_id where p.stato = 'da_pubblicare' and p.dal <= now() + interval '24 hours' and not g.collegato;
    if n > 0 then urg := urg || jsonb_build_object('tipo', 'gruppi', 'testo', n || ' post da pubblicare a mano nei gruppi entro oggi', 'link', '/dashboard/admin/marketing/gruppi', 'quando', now()); end if;
    select count(*) into n from mkt_post_gruppi p join mkt_gruppi_community g on g.id = p.gruppo_id where p.stato = 'da_pubblicare' and p.dal > now() + interval '24 hours' and p.dal <= now() + interval '48 hours' and not g.collegato;
    if n > 0 then fare := fare || jsonb_build_object('tipo', 'gruppi', 'testo', n || ' post da pubblicare a mano nei gruppi domani', 'link', '/dashboard/admin/marketing/gruppi', 'quando', now()); end if;
    select count(*) into n from mkt_gruppi_community where stato = 'proposto';
    if n > 0 then fare := fare || jsonb_build_object('tipo', 'gruppi', 'testo', n || ' gruppi trovati dall''IA da valutare', 'link', '/dashboard/admin/marketing/gruppi', 'quando', now()); end if;
  exception when others then null; end;
  begin
    select count(*) into n from mkt_articoli_blog where stato = 'programmato' and programmato_il < now() - interval '20 minutes';
    select n + count(*) into n from mkt_campagne_email where stato = 'programmata' and programmata_il < now() - interval '20 minutes';
    if n > 0 then urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', 'Il giro automatico è fermo: ' || n || ' contenuti dovevano già uscire', 'link', '/dashboard/admin/marketing/console', 'quando', now()); end if;
    select count(*) into n from mkt_richieste_guide where not email_inviata and created_at < now() - interval '30 minutes';
    if n > 0 then urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', n || ' guide richieste non sono state inviate', 'link', '/dashboard/admin/marketing/console', 'quando', now()); end if;
    -- 2.0.6 (C1): rimbalzi della settimana oltre il 2% degli invii (almeno 50 invii)
    select count(*) filter (where stato = 'rimbalzata'), count(*) into n, v_tot from mkt_invii_email where created_at > now() - interval '7 days';
    if v_tot >= 50 and n * 100 > v_tot * 2 then fare := fare || jsonb_build_object('tipo', 'fermo', 'testo', 'Rimbalzi alti: ' || n || ' email su ' || v_tot || ' non consegnate questa settimana (oltre il 2%). Controlla la lista: il dominio rischia', 'link', '/dashboard/admin/newsletter', 'quando', now()); end if;
    for r in select canale, pubblico, profilo from mkt_canali_social where collegato and ultimo_errore is not null loop
      urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', 'Il collegamento con ' || initcap(r.canale) || case when r.profilo <> 'tutte' then ' (' || r.profilo || ')' else '' end || case when r.pubblico = 'secondo' then ' (Academy)' else '' end || ' dà errore', 'link', '/dashboard/admin/marketing/canali' || case when r.pubblico = 'secondo' then '?p=secondo' else '' end, 'quando', now());
    end loop;
    for r in select id, canale, pubblico from mkt_post_social where stato = 'errore' and created_at > now() - interval '7 days' order by programmato_il loop
      urg := urg || jsonb_build_object('tipo', 'fermo', 'testo', 'Post ' || initcap(r.canale) || ' non uscito', 'link', '/dashboard/admin/marketing/' || case when r.pubblico = 'secondo' then 'secondo/' else '' end || 'social?post=' || r.id, 'quando', now());
    end loop;
  exception when others then null; end;
  begin
    select coalesce(jsonb_agg(x order by (x->>'quando') desc), '[]') into nov from (
      select jsonb_build_object('tipo', 'iscritta', 'testo', 'Nuovo iscritto: ' || coalesce(nullif(trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')), ''), 'senza nome'), 'link', '/dashboard/admin/newsletter', 'quando', created_at) x
        from mkt_persone where coalesce(pubblico, 'principale') = 'principale' and created_at > now() - interval '30 days'
      union all
      select jsonb_build_object('tipo', 'guida', 'testo', case when newsletter then 'Email dalla guida, con newsletter: ' else 'Email dalla guida: ' end || coalesce(nullif(nome, ''), email), 'link', '/dashboard/admin/newsletter', 'quando', created_at)
        from mkt_contatti_veri where created_at > now() - interval '30 days'
      union all
      select jsonb_build_object('tipo', 'traguardo', 'testo', 'Pubblicato: ' || left(coalesce(titolo, ''), 70), 'link', '/dashboard/admin/blog/' || id, 'quando', pubblicato_il)
        from mkt_articoli_blog where stato = 'pubblicato' and coalesce(lingua, public.mkt_lingua_principale()) = public.mkt_lingua_principale() and pubblicato_il > now() - interval '30 days'
      union all
      select jsonb_build_object('tipo', 'newsletter', 'testo', 'Newsletter inviata: ' || titolo || ' (' || coalesce(n_inviate, 0) || ' persone)', 'link', '/dashboard/admin/marketing/email/' || id, 'quando', inviata_il)
        from mkt_campagne_email where stato = 'inviata' and inviata_il > now() - interval '30 days'
    ) s;
  exception when others then null; end;
  begin
    select count(*) into v_tot from mkt_contatti_veri where newsletter;
    select count(*) into n from mkt_contatti_veri where newsletter and created_at <= now() - interval '30 days';
    foreach soglia in array array[10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000] loop
      if v_tot >= soglia and n < soglia then
        nov := jsonb_build_array(jsonb_build_object('tipo', 'traguardo', 'testo', 'Traguardo: ' || soglia || ' iscritti alla newsletter!', 'link', '/dashboard/admin/newsletter', 'quando', now())) || nov;
      end if;
    end loop;
    select count(*) into v_tot from mkt_post_social where stato = 'pubblicato';
    select count(*) into n from mkt_post_social where stato = 'pubblicato' and pubblicato_il <= now() - interval '30 days';
    foreach soglia in array array[1, 10, 50, 100, 250, 500, 1000] loop
      if v_tot >= soglia and n < soglia then
        nov := jsonb_build_array(jsonb_build_object('tipo', 'traguardo', 'testo', case when soglia = 1 then 'Primo post pubblicato sui social!' else 'Traguardo: ' || soglia || ' post pubblicati' end, 'link', '/dashboard/admin/marketing/social', 'quando', now())) || nov;
      end if;
    end loop;
    select sum(visite) into n from mkt_visite_pagine where giorno >= (date_trunc('week', now() at time zone 'Europe/Zurich') - interval '7 days')::date and giorno < date_trunc('week', now() at time zone 'Europe/Zurich')::date;
    if n > 0 and n > coalesce((select max(s) from (select sum(visite) s from mkt_visite_pagine
         where giorno < (date_trunc('week', now() at time zone 'Europe/Zurich') - interval '7 days')::date group by date_trunc('week', giorno)) w), 0) then
      nov := jsonb_build_array(jsonb_build_object('tipo', 'traguardo', 'testo', 'Record di visite: ' || n || ' la settimana scorsa', 'link', '/dashboard/admin/marketing', 'quando', date_trunc('week', now()))) || nov;
    end if;
  exception when others then null; end;
  return jsonb_build_object('da_fare', fare, 'urgenti', urg, 'novita', coalesce(nov, '[]'::jsonb));
end $$;
create or replace function public.mkt_newsletter_iscritti() returns table (principale bigint, secondo bigint, totale_principale bigint, totale_secondo bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mkt_ha_permesso('marketing') then return; end if;
  return query select
    (select count(*) from public.mkt_contatti_veri where newsletter),
    public.mkt_conta('select count(*) from public.mkt_contatti_secondo where consenso_il is not null and stato in (''nuovo'', ''in_serie'')'),
    (select count(*) from public.mkt_contatti_veri),
    public.mkt_conta('select count(*) from public.mkt_contatti_secondo');
end $$;
create or replace function public.mkt_numeri_settimane(p_settimane integer default 8) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_da date := (date_trunc('week', now() at time zone 'Europe/Zurich') - make_interval(weeks => greatest(1, least(p_settimane, 26)) - 1))::date;
        r jsonb;
begin
  if not (public.mkt_is_staff() or coalesce(auth.role(), '') = 'service_role') then raise exception 'Solo per lo staff'; end if;
  with sett as (select generate_series(v_da, date_trunc('week', now() at time zone 'Europe/Zurich')::date, interval '1 week')::date as s)
  select jsonb_agg(jsonb_build_object(
    'settimana', s.s,
    'iscrizioni', (select count(*) from public.mkt_iscrizioni i where i.tipo = 'principale' and (i.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'iscrizioni_secondo', (select count(*) from public.mkt_iscrizioni i where i.tipo = 'secondo' and (i.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'contatti_secondo', public.mkt_conta(format('select count(*) from public.mkt_contatti_secondo where (created_at at time zone %L)::date between %L and %L', 'Europe/Zurich', s.s, s.s + 6)),
    'paganti_nuovi', (select count(*) from (select persona_id, min(pagato_il) primo from public.mkt_pagamenti group by persona_id) p
                        where (p.primo at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'vendite', (select count(*) from public.mkt_pagamenti p where (p.pagato_il at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'contatti_guide', (select count(*) from public.mkt_contatti_veri c where (c.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'contatti_con_newsletter', (select count(*) from public.mkt_contatti_veri c where c.newsletter and (c.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'guide_richieste', (select coalesce(jsonb_object_agg(g.guida, g.n), '{}'::jsonb) from (select guida, count(*) n from public.mkt_richieste_guide r
                         where (r.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6 group by guida) g),
    'contatti_per_fonte', (select coalesce(jsonb_object_agg(f.fonte, f.n), '{}'::jsonb) from (select coalesce(fonte, 'diretto') fonte, count(*) n from public.mkt_contatti_veri c
                         where (c.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6 group by 1) f),
    'richieste', (select count(*) from public.mkt_richieste c where (c.created_at at time zone 'Europe/Zurich')::date between s.s and s.s + 6),
    'visite', (select coalesce(sum(v.visite), 0) from public.mkt_visite_pagine v where v.giorno between s.s and s.s + 6),
    'usciti', (select count(*) from public.mkt_articoli_blog b where b.stato = 'pubblicato' and coalesce(b.lingua, public.mkt_lingua_principale()) = public.mkt_lingua_principale()
                 and (b.pubblicato_il at time zone 'Europe/Zurich')::date between s.s and s.s + 6)
             + (select count(*) from public.mkt_post_social p where p.stato = 'pubblicato'
                 and (p.pubblicato_il at time zone 'Europe/Zurich')::date between s.s and s.s + 6)
             + (select count(*) from public.mkt_post_gruppi p where p.stato = 'pubblicato'
                 and (p.pubblicato_il at time zone 'Europe/Zurich')::date between s.s and s.s + 6)
  ) order by s.s desc) into r from sett s;
  return coalesce(r, '[]'::jsonb);
end $$;
create or replace function public.mkt_panoramica(p_giorni integer default 30, p_pubblico text default 'tutti') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare g int := greatest(1, least(coalesce(p_giorni, 30), 365));
  da timestamptz := now() - make_interval(days => g); prima timestamptz := now() - make_interval(days => 2 * g);
  pub text := coalesce(p_pubblico, 'tutti'); out jsonb := '{}'; lp text := public.mkt_lingua_principale();
  tz text := 'Europe/Zurich';
  oggi date := (now() at time zone 'Europe/Zurich')::date;
  lun date := date_trunc('week', now() at time zone 'Europe/Zurich')::date;
  passo int := case when g <= 7 then 1 else 7 end;
  inizio date := case when g <= 7 then (now() at time zone 'Europe/Zurich')::date - 6 else date_trunc('week', now() at time zone 'Europe/Zurich')::date - 7 * (least(13, greatest(4, g / 7)) - 1) end;
begin
  if not public.mkt_is_staff() then return out; end if;

  out := out || jsonb_build_object('kpi', jsonb_build_object(
    'newsletter', jsonb_build_object(
      'ora', (select count(*) from mkt_contatti_veri where newsletter),
      'nuovi', (select count(*) from mkt_contatti_veri where newsletter and coalesce(newsletter_consenso_il, created_at) > da),
      'nuovi_prima', (select count(*) from mkt_contatti_veri where newsletter and coalesce(newsletter_consenso_il, created_at) between prima and da),
      'serie', (select jsonb_agg(n order by w desc) from (select w, (select count(*) from mkt_contatti_veri where newsletter and coalesce(newsletter_consenso_il, created_at) <= now() - make_interval(weeks => w)) n from generate_series(0, 8) w) s)),
    'richieste', jsonb_build_object(
      'ora', (select count(*) from mkt_richieste),
      'nuovi', (select count(*) from mkt_richieste where created_at > da),
      'nuovi_prima', (select count(*) from mkt_richieste where created_at between prima and da),
      'da_leggere', (select count(*) from mkt_richieste where not coalesce(letta, false)),
      'serie', (select jsonb_agg(n order by w desc) from (select w, (select count(*) from mkt_richieste where created_at <= now() - make_interval(weeks => w)) n from generate_series(0, 8) w) s)),
    'pubblico_2', jsonb_build_object(
      'ora', (select count(*) from mkt_persone where pubblico = 'secondo'),
      'nuovi', (select count(*) from mkt_persone where pubblico = 'secondo' and created_at > da),
      'nuovi_prima', (select count(*) from mkt_persone where pubblico = 'secondo' and created_at between prima and da),
      'contatti', public.mkt_conta('select count(*) from public.mkt_contatti_secondo where consenso_il is not null and stato in (''nuovo'', ''in_serie'')'),
      'serie', (select jsonb_agg(n order by w desc) from (select w, (select count(*) from mkt_persone where pubblico = 'secondo' and created_at <= now() - make_interval(weeks => w)) n from generate_series(0, 8) w) s)),
    'visite', jsonb_build_object(
      'ora', (select coalesce(sum(visite), 0) from mkt_visite_pagine where giorno > (da at time zone tz)::date),
      'prima', (select coalesce(sum(visite), 0) from mkt_visite_pagine where giorno > (prima at time zone tz)::date and giorno <= (da at time zone tz)::date),
      'serie', (select jsonb_agg(n order by w desc) from (select w, (select coalesce(sum(visite), 0) from mkt_visite_pagine where giorno > oggi - (w + 1) * 7 and giorno <= oggi - w * 7) n from generate_series(0, 8) w) s))));

  out := out || jsonb_build_object('andamento', (
    select jsonb_agg(jsonb_build_object('da', d0, 'visite', v, 'iscritti', i) order by d0) from (
      select d0,
        (select coalesce(sum(visite), 0) from mkt_visite_pagine where giorno >= d0 and giorno < d0 + passo) v,
        (select count(*) from mkt_contatti_veri where newsletter and (coalesce(newsletter_consenso_il, created_at) at time zone tz)::date >= d0 and (coalesce(newsletter_consenso_il, created_at) at time zone tz)::date < d0 + passo)
        + (select count(*) from mkt_persone where (created_at at time zone tz)::date >= d0 and (created_at at time zone tz)::date < d0 + passo) i
      from (select (inizio + k * passo) d0 from generate_series(0, (oggi - inizio) / passo) k) gs) s));

  out := out || jsonb_build_object('percorso', jsonb_build_array(
    jsonb_build_object('nome', 'Visite al sito', 'n', (select coalesce(sum(visite), 0) from mkt_visite_pagine where giorno > (da at time zone tz)::date)),
    jsonb_build_object('nome', 'Guide scaricate', 'n', (select count(*) from mkt_richieste_guide where created_at > da)),
    jsonb_build_object('nome', 'Iscritti alla newsletter', 'n', (select count(*) from mkt_contatti_veri where newsletter and coalesce(newsletter_consenso_il, created_at) > da)),
    jsonb_build_object('nome', 'Iscritti al prodotto', 'n', (select count(*) from mkt_persone where coalesce(pubblico, 'principale') = 'principale' and created_at > da)),
    jsonb_build_object('nome', 'Progetti proposti', 'n', (select count(*) from mkt_richieste where created_at > da)),
    jsonb_build_object('nome', 'Paganti', 'n', (select count(distinct persona_id) from mkt_pagamenti where pagato_il > da))));

  out := out || jsonb_build_object('social', (
    select jsonb_agg(jsonb_build_object('canale', c, 'collegato', coalesce(cs.collegato, c = 'gruppi'),
      'usciti', (select count(*) from mkt_post_social p where p.canale = c and p.stato = 'pubblicato' and (pub = 'tutti' or coalesce(p.pubblico, 'principale') = pub) and (p.programmato_il at time zone tz)::date between lun and lun + 6)
                 + case when c = 'gruppi' then (select count(*) from mkt_post_gruppi where stato = 'pubblicato' and (dal at time zone tz)::date between lun and lun + 6) else 0 end,
      'coda', (select count(*) from mkt_post_social p where p.canale = c and p.stato = 'programmato' and (pub = 'tutti' or coalesce(p.pubblico, 'principale') = pub) and (p.programmato_il at time zone tz)::date between lun and lun + 6)
                 + case when c = 'gruppi' then (select count(*) from mkt_post_gruppi where stato = 'da_pubblicare' and (dal at time zone tz)::date between lun and lun + 6) else 0 end,
      'approvare', (select count(*) from mkt_post_social p where p.canale = c and p.stato = 'da_approvare' and (pub = 'tutti' or coalesce(p.pubblico, 'principale') = pub) and (p.programmato_il at time zone tz)::date between lun and lun + 6)
                 + case when c = 'gruppi' then (select count(*) from mkt_post_gruppi where stato = 'da_approvare' and (dal at time zone tz)::date between lun and lun + 6) else 0 end
    ) order by o) from (values ('facebook', 1), ('instagram', 2), ('linkedin', 3), ('tiktok', 4), ('gruppi', 5)) v(c, o)
      -- un rigo per social e pubblico (1.4.3): il profilo del secondo pubblico conta solo se ha profili propri e si guarda il secondo pubblico
      -- un rigo per social, pubblico e profilo (1.4.4: con un profilo per lingua un social ha più righe): collegato se almeno uno lo è
      left join lateral (select bool_or(x.collegato) collegato from mkt_canali_social x where x.canale = v.c and x.pubblico = case when pub = 'secondo'
        and coalesce((select valore from mkt_impostazioni where chiave = 'social_pubblico_2'), 'stessi') = 'propri' then 'secondo' else 'principale' end) cs on true));

  out := out || jsonb_build_object('liste', (
    select jsonb_agg(jsonb_build_object('nome', l.nome, 'codice', l.codice,
      'n', (select count(*) from mkt_contatti_veri c where c.newsletter and (c.liste is null or l.codice = any(c.liste))),
      'prossima', (select min(programmata_il) from mkt_campagne_email where lista = l.codice and stato in ('da_approvare', 'programmata') and programmata_il > now())) order by l.ordine)
    from mkt_liste_newsletter l where l.attiva));

  out := out || jsonb_build_object('incassi', jsonb_build_object(
    'collegato', exists (select 1 from mkt_pagamenti limit 1),
    'mese', (select coalesce(sum(importo), 0) from mkt_pagamenti where pagato_il >= date_trunc('month', now())),
    'pagamenti', (select count(*) from mkt_pagamenti where pagato_il >= date_trunc('month', now())),
    'mesi', (select jsonb_agg(jsonb_build_object('mese', to_char(m, 'YYYY-MM'), 'importo',
        (select coalesce(sum(importo), 0) from mkt_pagamenti where pagato_il >= m and pagato_il < m + interval '1 month')) order by m)
      from generate_series(date_trunc('month', now()) - interval '6 months', date_trunc('month', now()), interval '1 month') m)));

  out := out || jsonb_build_object('pubblicita', public.mkt_conta_json('select public.mkt_pubblicita_riepilogo()'));

  out := out || jsonb_build_object('prossime', coalesce((select jsonb_agg(x order by x->>'quando') from (
    select jsonb_build_object('tipo', canale, 'titolo', 'Post ' || initcap(canale), 'testo', left(regexp_replace(testo, '\s+', ' ', 'g'), 120), 'quando', programmato_il, 'stato', stato,
      'link', '/dashboard/admin/marketing/' || case when pubblico = 'secondo' then 'secondo/' else '' end || 'social?post=' || id) x
      from mkt_post_social where stato in ('da_approvare', 'programmato') and programmato_il between now() - interval '1 hour' and now() + interval '48 hours'
        and lingua = lp and (pub = 'tutti' or coalesce(pubblico, 'principale') = pub)
    union all
    select jsonb_build_object('tipo', 'blog', 'titolo', 'Articolo del blog', 'testo', titolo, 'quando', programmato_il, 'stato', stato, 'link', '/dashboard/admin/blog/' || id)
      from mkt_articoli_blog where stato in ('da_approvare', 'programmato') and lingua = lp and programmato_il between now() - interval '1 hour' and now() + interval '48 hours'
        and (pub = 'tutti' or coalesce(pubblico, 'principale') = pub)
    union all
    select jsonb_build_object('tipo', 'newsletter', 'titolo', case when destinatari = 'contatti_secondo' then 'Newsletter Academy' else 'Newsletter' end, 'testo', titolo, 'quando', programmata_il,
      'stato', case stato when 'programmata' then 'programmato' else stato end,
      'link', case when destinatari = 'contatti_secondo' then '/dashboard/admin/marketing/secondo/newsletter' else '/dashboard/admin/marketing/email/' || id end)
      from mkt_campagne_email where stato in ('da_approvare', 'programmata') and programmata_il between now() - interval '1 hour' and now() + interval '48 hours'
        and (pub = 'tutti' or (destinatari = 'contatti_secondo') = (pub = 'secondo'))
    union all
    select jsonb_build_object('tipo', 'gruppi', 'titolo', 'Post nel gruppo «' || coalesce(g.nome, '') || '»', 'testo', left(regexp_replace(p.testo, '\s+', ' ', 'g'), 120), 'quando', p.dal,
      'stato', case when p.stato = 'da_pubblicare' and not coalesce(g.collegato, false) then 'a_mano' when p.stato = 'da_pubblicare' then 'programmato' else p.stato end, 'link', '/dashboard/admin/marketing/gruppi')
      from mkt_post_gruppi p left join mkt_gruppi_community g on g.id = p.gruppo_id
      where p.stato in ('da_approvare', 'da_pubblicare') and p.dal between now() - interval '1 hour' and now() + interval '48 hours'
    limit 60) t), '[]'::jsonb));

  out := out || jsonb_build_object('aggiornato', now());
  return out;
end $$;

-- C7: l'approvazione automatica non parte nei settori sensibili
create or replace function public.mkt_approva_automatici() returns integer
language plpgsql security definer set search_path = public as $$
declare n1 int := 0; n2 int := 0;
begin
  if coalesce((select valore from public.mkt_impostazioni where chiave = 'approvazione_automatica'), 'no') <> 'si' then return 0; end if;
  -- 2.0.6 (C7): nei settori sensibili nessun post esce senza approvazione
  if coalesce((select valore from public.mkt_impostazioni where chiave = 'settore_sensibile'), 'no') = 'si' then return 0; end if;
  update public.mkt_post_social set stato = 'programmato', approvato_auto = true, updated_at = now()
    where stato = 'da_approvare' and rischio = 'basso' and richiesta_id is null and coalesce(revisione, '') <> 'attesa'
      and not exists (select 1 from public.mkt_ia_lavori l where l.id = mkt_post_social.lavoro_id and l.manuale)
      and programmato_il <= now() + interval '15 minutes' and programmato_il > now() - interval '1 day';
  get diagnostics n1 = row_count;
  update public.mkt_post_gruppi set stato = 'da_pubblicare', approvato_auto = true
    where stato = 'da_approvare' and rischio = 'basso' and richiesta_id is null and coalesce(revisione, '') <> 'attesa'
      and not exists (select 1 from public.mkt_ia_lavori l where l.id = mkt_post_gruppi.lavoro_id and l.manuale)
      and dal <= now() + interval '15 minutes' and dal > now() - interval '1 day';
  get diagnostics n2 = row_count;
  return n1 + n2;
end $$;

-- Registro delle versioni: questa versione è installata
insert into public.mkt_versioni (versione, note) values ('2.0.6', 'Contatti: rimbalzi e spam, disiscrizione a un clic, registro dei consensi, esclusi, settori sensibili')
  on conflict (versione) do nothing;
