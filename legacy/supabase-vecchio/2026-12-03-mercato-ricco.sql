-- Fase 1 «Il mercato ricco»: scheda di lavoro come le fasi 2-6, più lo storico delle schede approvate.
create table nocanty_private.market_work (
  company_id uuid not null,
  user_id uuid not null,
  description text not null default '',
  rationale text not null default '',
  feedback text not null default '',
  revision integer not null default 0,
  primary key (company_id, user_id),
  foreign key (company_id, user_id) references nocanty_private.coaching(company_id, user_id) on delete cascade
);
alter table nocanty_private.market_work enable row level security;

create or replace function nocanty_private.edit_market(p_company uuid, p_user uuid, p_action text, p_revision integer, p_description text, p_rationale text, p_feedback text)
 returns void language plpgsql security definer set search_path to '' as $function$
declare actor uuid:=auth.uid(); reviewing boolean:=p_action='return'; sent boolean; ver integer;
begin
 if p_action is null or p_action not in ('save','submit','return') then raise exception 'Azione non valida' using errcode='22023'; end if;
 perform 1 from nocanty_private.memberships where user_id=actor and company_id=p_company
 and role=case when reviewing then 'admin' else 'client' end for share;
 if not found or (not reviewing and actor is distinct from p_user) then raise exception 'Permesso richiesto' using errcode='42501'; end if;
 select submitted into sent from nocanty_private.coaching where company_id=p_company and user_id=p_user and stage=1 for update;
 if not found or sent<>reviewing then raise exception 'Stato cambiato. Riapri la dashboard.' using errcode='55000'; end if;
 select revision into ver from nocanty_private.market_work where company_id=p_company and user_id=p_user;
 if coalesce(ver,0) is distinct from p_revision then raise exception 'Bozza aggiornata in un’altra sessione. Riapri la dashboard.' using errcode='55000'; end if;
 if reviewing then
  if coalesce(length(btrim(p_feedback)),0) not between 1 and 4000 then raise exception 'Inserisci un commento.' using errcode='22023'; end if;
  insert into nocanty_private.market_work(company_id,user_id,feedback,revision) values(p_company,p_user,btrim(p_feedback),1)
  on conflict(company_id,user_id) do update set feedback=excluded.feedback,revision=market_work.revision+1;
  update nocanty_private.coaching set submitted=false where company_id=p_company and user_id=p_user;
 else
  if p_description is null or p_rationale is null or greatest(length(p_description),length(p_rationale))>8000
   or (p_action='submit' and (btrim(p_description)='' or btrim(p_rationale)='')) then
   raise exception 'Per inviare, completa entrambi i campi (massimo 8000 caratteri ciascuno).' using errcode='22023';
  end if;
  insert into nocanty_private.market_work(company_id,user_id,description,rationale,revision)
  values(p_company,p_user,p_description,p_rationale,1) on conflict(company_id,user_id) do update
  set description=excluded.description,rationale=excluded.rationale,revision=market_work.revision+1;
  if p_action='submit' then perform nocanty_private.advance_coaching(p_company,p_user,1,false); end if;
 end if;
 insert into nocanty_private.audit(company_id,actor_id,action,subject_id) values(p_company,actor,'market.'||p_action,p_user);
end; $function$;

create or replace function public.nocanty_private_edit_market(p_company uuid, p_user uuid, p_action text, p_revision integer, p_description text, p_rationale text, p_feedback text)
 returns void language sql set search_path to '' as $function$
 select nocanty_private.edit_market(p_company,p_user,p_action,p_revision,p_description,p_rationale,p_feedback)
$function$;

revoke all on function nocanty_private.edit_market(uuid,uuid,text,integer,text,text,text) from public, anon;
revoke all on function public.nocanty_private_edit_market(uuid,uuid,text,integer,text,text,text) from public, anon;
grant execute on function nocanty_private.edit_market(uuid,uuid,text,integer,text,text,text) to authenticated;
grant execute on function public.nocanty_private_edit_market(uuid,uuid,text,integer,text,text,text) to authenticated;

-- L'invio della fase 1 richiede ora la scheda compilata.
create or replace function nocanty_private.advance_coaching(p_company uuid, p_user uuid, p_stage integer, p_approve boolean)
 returns smallint language plpgsql security definer set search_path to '' as $function$
declare
  v_actor uuid := auth.uid();
  v_stage smallint;
begin
  if p_stage is null or p_stage not between 1 and 6 or p_approve is null then
    raise exception 'Fase non valida' using errcode = '22023';
  end if;
  perform 1 from nocanty_private.memberships
  where user_id = v_actor and company_id = p_company
    and role = case when p_approve then 'admin' else 'client' end
  for share;
  if not found or (not p_approve and p_user is distinct from v_actor) then
    raise exception 'Permesso richiesto' using errcode = '42501';
  end if;
  if p_stage=1 and not p_approve and not exists (
   select 1 from nocanty_private.market_work where company_id=p_company and user_id=p_user and btrim(description)<>'' and btrim(rationale)<>''
  ) then raise exception 'Completa prima la scheda del mercato ricco.' using errcode='22023'; end if;
  if p_stage=2 and not p_approve and not exists (
   select 1 from nocanty_private.niche_work where company_id=p_company and user_id=p_user and btrim(description)<>'' and btrim(rationale)<>''
  ) then raise exception 'Completa prima la scheda della micronicchia.' using errcode='22023'; end if;
  if p_stage=3 and not p_approve and not exists (
   select 1 from nocanty_private.solution_work where company_id=p_company and user_id=p_user and btrim(description)<>'' and btrim(rationale)<>''
  ) then raise exception 'Completa prima la scheda della soluzione.' using errcode='22023'; end if;
  if p_stage=4 and not p_approve and not exists (
   select 1 from nocanty_private.structure_work where company_id=p_company and user_id=p_user and btrim(description)<>'' and btrim(rationale)<>''
  ) then raise exception 'Completa prima la scheda della struttura.' using errcode='22023'; end if;
  if p_stage=5 and not p_approve and not exists (
   select 1 from nocanty_private.commercial_work where company_id=p_company and user_id=p_user and btrim(description)<>'' and btrim(rationale)<>''
  ) then raise exception 'Completa prima la scheda del metodo commerciale.' using errcode='22023'; end if;
  if p_stage=6 and not p_approve and not exists (
   select 1 from nocanty_private.action_work where company_id=p_company and user_id=p_user and btrim(description)<>'' and btrim(rationale)<>''
  ) then raise exception 'Completa prima la scheda della mentalità in azione.' using errcode='22023'; end if;
  update nocanty_private.coaching
  set stage = stage + case when p_approve then 1 else 0 end, submitted = not p_approve
  where company_id = p_company and user_id = p_user and stage = p_stage and submitted = p_approve
  returning stage into v_stage;
  if not found then
    raise exception 'Transizione non disponibile' using errcode = '55000';
  end if;
  insert into nocanty_private.audit(company_id,actor_id,action,subject_id)
  values (p_company,v_actor,case when p_approve then 'coaching.approve' else 'coaching.submit' end,p_user);
  return v_stage;
end;
$function$;

-- Dashboard: scheda della fase corrente (ora anche la 1) e storico delle schede approvate.
create or replace function public.nocanty_private_dashboard(p_company uuid)
 returns jsonb language plpgsql stable set search_path to '' as $function$
declare member_role text;
begin
  select role into member_role from nocanty_private.memberships
  where company_id=p_company and user_id=(select auth.uid());
  if not found then
    raise exception 'Società non accessibile' using errcode='42501';
  end if;
  return jsonb_build_object(
    'role',member_role,
    'coaching',coalesce((select jsonb_agg(to_jsonb(r) order by r.user_id) from
      (select c.user_id, c.stage, c.submitted,
        case c.stage when 1 then to_jsonb(mk) when 2 then to_jsonb(w) when 3 then to_jsonb(sol) when 4 then to_jsonb(st) when 5 then to_jsonb(cm) when 6 then to_jsonb(ac) end as work,
        coalesce((select jsonb_agg(jsonb_build_object('stage',a.stage,'description',a.description,'rationale',a.rationale) order by a.stage)
          from (values (1,mk.description,mk.rationale),(2,w.description,w.rationale),(3,sol.description,sol.rationale),
                       (4,st.description,st.rationale),(5,cm.description,cm.rationale),(6,ac.description,ac.rationale)) a(stage,description,rationale)
          where a.stage < c.stage and coalesce(a.description,'')<>''),'[]'::jsonb) as archive
       from nocanty_private.coaching c
       left join nocanty_private.market_work mk using(company_id,user_id)
       left join nocanty_private.niche_work w using(company_id,user_id)
       left join nocanty_private.solution_work sol using(company_id,user_id)
       left join nocanty_private.structure_work st using(company_id,user_id)
       left join nocanty_private.commercial_work cm using(company_id,user_id)
       left join nocanty_private.action_work ac using(company_id,user_id)
       where c.company_id=p_company) r),'[]'::jsonb),
    'contacts',case when member_role='admin' then coalesce(
      (select jsonb_agg(to_jsonb(r) order by r.name,r.id) from
        (select id,name from nocanty_private.contacts where company_id=p_company) r),'[]'::jsonb)
      else '[]'::jsonb end
  );
end;
$function$;

-- Lettura: il cliente vede la propria scheda; l'amministratore quando è inviata o già approvata.
grant select on nocanty_private.market_work to authenticated;
create policy read_market on nocanty_private.market_work for select to authenticated using (
 (user_id = (select auth.uid())) or exists (
  select 1 from nocanty_private.coaching c join nocanty_private.memberships m on m.company_id = c.company_id
  where m.role = 'admin' and m.user_id = (select auth.uid()) and c.company_id = market_work.company_id
    and c.user_id = market_work.user_id and (c.submitted or c.stage > 1)));
