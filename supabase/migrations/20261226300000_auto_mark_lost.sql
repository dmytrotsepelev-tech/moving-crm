-- Settings, Sales, Common: "Automatically mark opportunities as lost after move date passes" (Smart Moving does this after N days).
-- Does nothing until an admin saves that page in the CRM with the switch on: with no saved value the function stops at once.
-- Only leads and open quotes whose move date passed more than N days ago. Left alone: signed, paid, or with an open task still to come.
create or replace function public.crm_auto_mark_lost(p_dry boolean default false) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; days int; today date := (now() at time zone 'America/Los_Angeles')::date; ids uuid[];
begin
  select value into v from crm_settings where key = 'smx:sales-common';
  if not p_dry and coalesce(v->>'useAutoMarkEstimatesLost','false') <> 'true' then return 0; end if;
  days := case when v->>'daysToWaitForAutoMarkEstimatesLost' ~ '^\d{1,4}$' then (v->>'daysToWaitForAutoMarkEstimatesLost')::int else 100 end;
  days := greatest(days, 7);
  select array_agg(o.id) into ids from (
    select o.id from crm_opportunities o
     where o.status in ('lead','opportunity') and o.service_date < today - days
       and coalesce(o.payments_total,0) = 0
       and not exists (select 1 from crm_signatures s where s.opp_id = o.id)
       and not exists (select 1 from crm_activities a where a.opp_id = o.id and a.kind = 'task' and not a.done and not a.deleted and a.due_at >= today)
     order by o.service_date limit 200) o;
  if p_dry or ids is null then return coalesce(array_length(ids,1),0); end if;
  update crm_opportunities set status = 'lost', updated_at = now(),
    extra = coalesce(extra,'{}'::jsonb) || jsonb_build_object('lost_reason','Move date passed','lost_by','Automatic','lost_at',now())
   where id = any(ids) and status in ('lead','opportunity');
  insert into crm_activities(opp_id,kind,body,created_by)
    select x,'status','Marked lost: the move date passed more than '||days||' days ago (automatic)','Automatic' from unnest(ids) x;
  return array_length(ids,1);
end $$;
revoke all on function public.crm_auto_mark_lost(boolean) from public, anon, authenticated;
select cron.schedule('crm-auto-mark-lost','35 12 * * *','select public.crm_auto_mark_lost()');
