-- SteadyPost 2.0.7 — settori sensibili: un contenuto bocciato dal Brand Controller non si pubblica
-- Con settore_sensibile = 'si' (domanda A3b: salute, legale, finanza) un contenuto con revisione «bocciato»
-- (bocciato e non rifatto) non va verso l'uscita, nemmeno se il cliente lo approva:
-- si scarta o si chiede al direttore di rifarlo. Fuori dai settori sensibili non cambia niente.
-- Il blocco è nel database: vale dal pannello, dalla chat, da Telegram e da WhatsApp. Si può applicare più volte.

create or replace function public.mkt_bocciato_sensibile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- da «da approvare» o «bozza» verso un'uscita (il giro di pubblicazione di ciò che era già programmato non si tocca)
  if old.stato in ('da_approvare', 'bozza') and new.stato in ('programmato', 'programmata', 'da_pubblicare', 'pubblicato', 'in_invio', 'inviata', 'approvato')
     and coalesce(new.revisione, '') = 'bocciato'
     and coalesce((select valore from public.mkt_impostazioni where chiave = 'settore_sensibile'), 'no') = 'si' then
    raise exception 'Settore sensibile: questo contenuto è stato bocciato dal Brand Controller e non si può pubblicare. Scartalo o chiedi al direttore di rifarlo.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

do $do$ declare t text; begin
  foreach t in array array['mkt_post_social', 'mkt_articoli_blog', 'mkt_campagne_email', 'mkt_post_gruppi'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists mkt_bocciato_sensibile on public.%I', t);
    execute format('create trigger mkt_bocciato_sensibile before update of stato on public.%I for each row execute function public.mkt_bocciato_sensibile()', t);
  end loop;
end $do$;

insert into public.mkt_versioni (versione, note) values ('2.0.7', 'Settori sensibili: un contenuto bocciato dal Brand Controller non si pubblica nemmeno se approvato')
  on conflict (versione) do nothing;
