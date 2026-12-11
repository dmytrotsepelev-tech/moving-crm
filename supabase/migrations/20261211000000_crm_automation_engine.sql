-- Automation rules copied from SmartMoving (lead routing, follow-up sequences, booked/completed hand-offs).
-- Rules live in crm_settings key 'automation'; master switch 'automation_on'.
-- Only changes made in the CRM fire them: rows the hourly SmartMoving copy updates (updated_at = sm_synced_at)
-- are skipped, because SmartMoving runs its own automations on those while both systems are used.
alter table public.crm_activities add column if not exists auto_rule text, add column if not exists auto_step int, add column if not exists due_ts timestamptz;
create table if not exists public.crm_automation_log (id bigserial primary key, opp_id uuid, rule text, event text, action text, note text, at timestamptz default now());
alter table public.crm_automation_log enable row level security;
insert into crm_settings(key,value) values ('automation_on','true'::jsonb) on conflict (key) do nothing;

create or replace function public.crm_auto_step_task(p_opp uuid, p_rule text, p_step int) returns uuid
language plpgsql security definer set search_path=public as $$
declare r jsonb; a jsonb; s jsonb; due timestamptz; tid uuid; rep text;
begin
  select x into r from crm_settings cs, jsonb_array_elements(cs.value) x where cs.key='automation' and x->>'name'=p_rule limit 1;
  if r is null then return null; end if;
  select x into a from jsonb_array_elements(r->'actions') x where x->>'type'='followups' limit 1;
  s := a->'steps'->(p_step-1);
  if s is null then return null; end if;
  due := now() + make_interval(days => coalesce((s->>'days')::int,0), hours => coalesce((s->>'hours')::int,0));
  select sales_rep into rep from crm_opportunities where id=p_opp;
  insert into crm_activities(opp_id,kind,body,due_at,done,created_by,task_type,auto_rule,auto_step,due_ts)
  values (p_opp,'task',coalesce(s->>'title','Follow up'), (due at time zone 'America/Los_Angeles')::date, false,
          'Automation: '||p_rule||coalesce(' · '||rep,''), case lower(coalesce(s->>'kind','call')) when 'cmet' then 'call' else lower(coalesce(s->>'kind','call')) end, p_rule, p_step, due)
  returning id into tid;
  insert into crm_automation_log(opp_id,rule,event,action,note) values (p_opp,p_rule,'step','follow-up '||p_step,s->>'title');
  return tid;
end $$;

create or replace function public.crm_auto_fire(p_opp uuid, p_event text) returns void
language plpgsql security definer set search_path=public as $$
declare r jsonb; a jsonb; o crm_opportunities; matched boolean; n int; who text; ex jsonb;
begin
  if coalesce((select value::text from crm_settings where key='automation_on'),'true') <> 'true' then return; end if;
  for r in select x from crm_settings cs, jsonb_array_elements(cs.value) with ordinality t(x,ord) where cs.key='automation' order by ord loop
    if r->>'event' <> p_event or not coalesce((r->>'on')::boolean,false) then continue; end if;
    select * into o from crm_opportunities where id=p_opp;
    matched := coalesce(r#>>'{when,operator}','Always') = 'Always';
    if not matched then continue; end if;
    for a in select * from jsonb_array_elements(r->'actions') loop
      if a->>'type'='route' and o.sales_rep is null then
        select count(*) into n from crm_automation_log where rule=r->>'name' and action='routed';
        who := a->'to'->>(n % greatest(jsonb_array_length(a->'to'),1));
        if who is not null and who <> '?' then
          insert into crm_automation_log(opp_id,rule,event,action,note) values (p_opp,r->>'name',p_event,'routed',who);
          update crm_opportunities set sales_rep = who where id=p_opp;
        end if;
      elsif a->>'type'='followups' then
        if coalesce((a->>'end_others')::boolean,false) then
          update crm_activities set deleted=true where opp_id=p_opp and kind='task' and not done and auto_rule is not null and auto_rule <> r->>'name' and not coalesce(deleted,false);
        end if;
        if not exists (select 1 from crm_activities where opp_id=p_opp and auto_rule=r->>'name' and not done and not coalesce(deleted,false)) then
          insert into crm_automation_log(opp_id,rule,event,action) values (p_opp,r->>'name',p_event,'sequence started');
          perform crm_auto_step_task(p_opp, r->>'name', 1);
        end if;
      elsif a->>'type'='assign' then
        who := a->'to'->>0;
        if who is not null and who <> '?' then
          ex := coalesce(o.extra,'{}'::jsonb) || jsonb_build_object(a->>'field', who);
          update crm_opportunities set extra = ex where id=p_opp;
          insert into crm_automation_log(opp_id,rule,event,action,note) values (p_opp,r->>'name',p_event,'assigned '||(a->>'field'),who);
        end if;
      end if;
    end loop;
    if coalesce((r->>'stop')::boolean,true) then exit; end if;
  end loop;
end $$;

create or replace function public.crm_auto_opp_trg() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if NEW.imported and NEW.updated_at is not distinct from NEW.sm_synced_at then return NEW; end if;
  if pg_trigger_depth() > 3 then return NEW; end if;
  if TG_OP='INSERT' then
    if NEW.status in ('lead','opportunity') then
      if NEW.sales_rep is null then perform crm_auto_fire(NEW.id,'LeadCreated'); else perform crm_auto_fire(NEW.id,'LeadAssigned'); end if;
    end if;
    return NEW;
  end if;
  if NEW.sales_rep is not null and OLD.sales_rep is distinct from NEW.sales_rep and NEW.status in ('lead','opportunity') then perform crm_auto_fire(NEW.id,'LeadAssigned'); end if;
  if NEW.sent_at is not null and OLD.sent_at is null then perform crm_auto_fire(NEW.id,'EstimateSent'); end if;
  if NEW.status is distinct from OLD.status then
    if NEW.status in ('booked','lost','bad_lead','cancelled','closed') then
      update crm_activities set deleted=true where opp_id=NEW.id and kind='task' and not done and auto_rule is not null and not coalesce(deleted,false);
    end if;
    if NEW.status='booked' then perform crm_auto_fire(NEW.id,'Booked'); end if;
    if NEW.status='completed' then perform crm_auto_fire(NEW.id,'JobCompleted'); end if;
    if NEW.status in ('lost','bad_lead') then perform crm_auto_fire(NEW.id,'LeadLost'); end if;
  end if;
  return NEW;
end $$;
create or replace trigger crm_auto_opp after insert or update of status, sales_rep, sent_at on public.crm_opportunities for each row execute function public.crm_auto_opp_trg();

create or replace function public.crm_auto_task_trg() returns trigger
language plpgsql security definer set search_path=public as $$
declare st text;
begin
  if NEW.auto_rule is not null and NEW.done and not coalesce(OLD.done,false) and not coalesce(NEW.deleted,false) then
    select status into st from crm_opportunities where id=NEW.opp_id;
    if st in ('lead','opportunity') then perform crm_auto_step_task(NEW.opp_id, NEW.auto_rule, coalesce(NEW.auto_step,1)+1); end if;
  end if;
  return NEW;
end $$;
create or replace trigger crm_auto_task after update of done on public.crm_activities for each row execute function public.crm_auto_task_trg();
