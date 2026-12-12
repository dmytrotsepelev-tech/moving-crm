-- Per-job profitability (pnljob.js). Admin only, read-only.
-- crm_ingest_profit_ids: job list for tools/sm-profit-copy.js (read-only copy of SmartMoving's Profitability tab).
create or replace function public.crm_ingest_profit_ids(k text, since date default '2025-10-01')
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare ok boolean;
begin
  select exists(select 1 from sm_private_settings where name='CRM_INGEST_KEY_PROFIT' and value=k and updated_at > now() - interval '6 hours') into ok;
  if not ok then raise exception 'bad key'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',sm_id,'q',quote_number) order by service_date desc),'[]'::jsonb)
          from sm_opp_list where status in ('Completed','Closed','Booked') and service_date >= since);
end $fn$;
grant execute on function public.crm_ingest_profit_ids(text, date) to anon, authenticated;

-- crm_profit({q}): SmartMoving's Profitability tab for job #q (sm_profit_exp), the P&L model (crm_settings 'profit_pl')
-- and, for every month, the number of finished jobs (Completed/Closed) with their SmartMoving revenue and expenses by category.
-- pnljob.js spreads each P&L line over the month's jobs from these numbers.
create or replace function public.crm_profit(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; ok boolean;
  q int := nullif(p->>'q','')::int; job jsonb; months jsonb; pl jsonb;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active and u.role='admin'
      and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) into ok;
  if not ok then raise exception 'Admins only'; end if;
  select value into pl from crm_settings where key='profit_pl';
  if q is not null then
    select jsonb_build_object('q',x.quote_number,'totals',x.totals,'expenses',x.expenses,'synced_at',x.synced_at,
             'month',to_char(o.service_date,'YYYY-MM'),'status',o.status)
      into job from sm_profit_exp x left join sm_opp_list o on o.sm_id=x.opportunity_id where x.quote_number=q;
  end if;
  with j as (select x.*, to_char(o.service_date,'YYYY-MM') m from sm_profit_exp x join sm_opp_list o on o.sm_id=x.opportunity_id
             where o.status in ('Completed','Closed')),
  c as (select j.m, e->>'category' cat, sum((e->>'total')::numeric) t from j, jsonb_array_elements(coalesce(j.expenses,'[]')) e group by 1,2),
  mm as (select m, count(*) n, round(sum(coalesce((totals->>'revenue')::numeric,0)),2) rev, round(sum(coalesce((totals->>'expenses')::numeric,0)),2) ex from j group by 1)
  select coalesce(jsonb_object_agg(mm.m, jsonb_build_object('jobs',mm.n,'rev',mm.rev,'exp',mm.ex,
           'cat',(select coalesce(jsonb_object_agg(c.cat, round(c.t,2)),'{}'::jsonb) from c where c.m=mm.m))),'{}'::jsonb)
    into months from mm where mm.m is not null;
  return jsonb_build_object('pl',pl,'job',job,'months',months);
end $fn$;
revoke all on function public.crm_profit(jsonb) from public, anon;
grant execute on function public.crm_profit(jsonb) to authenticated;
-- SmartMoving's "Additional Service" expense lines belong with the P&L's "Other expenses" line.
update crm_settings set value = jsonb_set(value,'{lines}',(select jsonb_agg(case when l->>'pl'='Other expenses' then jsonb_set(l,'{sm}','["Additional Service"]') else l end) from jsonb_array_elements(value->'lines') l)), updated_at=now() where key='profit_pl';
