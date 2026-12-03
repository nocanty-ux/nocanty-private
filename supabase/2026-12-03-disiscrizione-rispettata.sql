-- Chi si è disiscritto torna a ricevere la newsletter solo se si iscrive di nuovo proprio alla newsletter,
-- non quando chiede un avviso libro, l'invito Cria o una guida.
create or replace function nocanty_private.add_to_list(p_email text, p_name text, p_locale text, p_source text, p_list text)
 returns uuid language plpgsql security definer set search_path to ''
as $function$
declare v_id uuid; v_email text := lower(btrim(p_email));
begin
  if v_email is null or v_email not like '%@%' then return null; end if;
  insert into nocanty_private.email_contacts(email, name, locale, source)
  values (v_email, coalesce(btrim(p_name), ''), coalesce(p_locale, 'it'), coalesce(p_source, ''))
  on conflict (email) do update set
    name = case when nocanty_private.email_contacts.name = '' then excluded.name else nocanty_private.email_contacts.name end,
    unsubscribed_at = case when p_list = 'newsletter' then null else nocanty_private.email_contacts.unsubscribed_at end
  returning id into v_id;
  insert into nocanty_private.email_list_members(contact_id, list) values (v_id, p_list) on conflict do nothing;
  return v_id;
end $function$;
