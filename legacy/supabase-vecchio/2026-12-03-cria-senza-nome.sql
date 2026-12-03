-- L'invito Cria chiede solo l'email: il sito mette il titolo dell'evento nel campo nome.
-- Negli Iscritti il nome resta vuoto, così non compare il titolo al posto della persona.
create or replace function nocanty_private.on_contact_message()
 returns trigger language plpgsql security definer set search_path to ''
as $function$
begin
  if new.message like 'lab-event-invite:%' then
    perform nocanty_private.add_to_list(new.email, '', new.locale, 'Invito Cria', 'Invito Cria');
  end if;
  return new;
end $function$;
