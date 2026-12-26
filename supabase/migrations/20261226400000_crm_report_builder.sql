/* Own reports (Dec 26, 2026): pick what to group by, the numbers and the filters, and save it. Office only. Reads crm_opportunities; no text of a request is ever run as a query. */
create table if not exists public.crm_saved_reports(id uuid primary key default gen_random_uuid(), name text not null, spec jsonb not null, by_name text, at timestamptz default now());
alter table public.crm_saved_reports enable row level security;
create or replace function public.crm_report_dim(k text, o crm_opportunities, reason text) returns text language sql stable set search_path to 'public' as $f$
  select case k
    when 'rmonth' then to_char(o.created_at at time zone 'America/Los_Angeles','YYYY-MM') when 'rweek' then to_char(date_trunc('week',o.created_at at time zone 'America/Los_Angeles'),'YYYY-MM-DD')
    when 'rday' then trim(to_char(o.created_at at time zone 'America/Los_Angeles','ID Day')) when 'rhour' then to_char(o.created_at at time zone 'America/Los_Angeles','HH24')||':00'
    when 'mmonth' then coalesce(to_char(o.service_date,'YYYY-MM'),'No move date') when 'mday' then coalesce(trim(to_char(o.service_date,'ID Day')),'No move date')
    when 'source' then coalesce(nullif(o.source,''),'Not known') when 'rep' then coalesce(nullif(o.sales_rep,''),'Nobody assigned')
    when 'status' then o.status when 'type' then coalesce(nullif(o.move_type,''),'Local') when 'size' then coalesce(nullif(o.move_size,''),'Not known')
    when 'city' then coalesce(nullif(initcap(trim(o.origin_city)),''),'Not known') when 'dcity' then coalesce(nullif(initcap(trim(o.dest_city)),''),'Not known') when 'zip' then coalesce(substring(o.origin_zip from '^\d{5}'),'Not known')
    when 'reason' then case when o.status in('lost','cancelled') then coalesce(reason,'No reason given') else 'Not lost' end
    when 'lead' then case when o.service_date is null then 'No move date' when o.service_date-(o.created_at at time zone 'America/Los_Angeles')::date<4 then '1. 0 to 3 days' when o.service_date-(o.created_at at time zone 'America/Los_Angeles')::date<8 then '2. 4 to 7 days'
       when o.service_date-(o.created_at at time zone 'America/Los_Angeles')::date<15 then '3. 8 to 14 days' when o.service_date-(o.created_at at time zone 'America/Los_Angeles')::date<31 then '4. 15 to 30 days' else '5. Over 30 days' end
    else '' end $f$;
create or replace function public.crm_reports_own(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
#variable_conflict use_column
declare me crm_users := crm_office_me(); act text := coalesce(p->>'action','run'); s jsonb := coalesce(p->'spec','{}'::jsonb); td date := (now() at time zone 'America/Los_Angeles')::date;
  k1 text := coalesce(nullif(s->>'d1',''),'source'); k2 text := coalesce(s->>'d2',''); basis text := coalesce(nullif(s->>'basis',''),'received');
  f1 date := coalesce(nullif(s->>'from','')::date,td-365); f2 date := coalesce(nullif(s->>'to','')::date,td); rid uuid := nullif(p->>'id','')::uuid;
begin
  if act='list' then
    return jsonb_build_object('saved',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'spec',spec,'by',by_name,'at',at) order by lower(name)) from crm_saved_reports),'[]'::jsonb),
      'sources',(select jsonb_agg(x order by x) from (select distinct source x from crm_opportunities where created_at>now()-interval '3 years' and source<>'') q),'reps',(select jsonb_agg(x order by x) from (select distinct sales_rep x from crm_opportunities where created_at>now()-interval '3 years' and sales_rep<>'') q));
  elsif act='save' then
    if coalesce(trim(p->>'name'),'')='' then raise exception 'Give the report a name'; end if;
    if length(s::text)>4000 then raise exception 'This report is too large to save'; end if;
    insert into crm_saved_reports(id,name,spec,by_name) values(coalesce(rid,gen_random_uuid()),left(trim(p->>'name'),80),s,me.name) on conflict(id) do update set name=excluded.name,spec=excluded.spec,at=now() returning id into rid;
    return jsonb_build_object('id',rid);
  elsif act='delete' then
    delete from crm_saved_reports where id=rid; return jsonb_build_object('ok',true);
  elsif act<>'run' then raise exception 'Unknown action'; end if;
  return (with o as materialized (select o as r, o.status in('booked','completed','closed') w, coalesce(q.lost_reason,o.extra->>'lost_reason',q.cancel_reason,o.extra->>'cancel_reason') rs, coalesce(o.actual_total,o.est_total) amt, o.est_total est
      from crm_opportunities o left join ins_q q on q.q=o.quote_number
      where (case basis when 'moved' then o.service_date when 'booked' then o.booked_at else (o.created_at at time zone 'America/Los_Angeles')::date end) between f1 and f2 and o.status<>'bad_lead'
        and (basis<>'booked' or o.status in('booked','completed','closed'))
        and (coalesce(s->>'source','')='' or o.source=s->>'source') and (coalesce(s->>'rep','')='' or o.sales_rep=s->>'rep') and (coalesce(s->>'type','')='' or coalesce(nullif(o.move_type,''),'Local')=s->>'type')
        and (coalesce(s->>'status','')='' or case s->>'status' when 'won' then o.status in('booked','completed','closed') when 'open' then o.status in('lead','opportunity') else o.status=s->>'status' end)),
    a as (select crm_report_dim(k1,o.r,o.rs) a, crm_report_dim(k2,o.r,o.rs) b, o.w, o.amt, o.est from o),
    g as (select a.a, a.b, grouping(a.a) ga, count(*) n, count(*) filter (where est>0) quoted, count(*) filter (where w) won, coalesce(sum(amt) filter (where w),0)::numeric(14,0) money, (avg(amt) filter (where w and amt>0))::numeric(14,0) avgjob, (avg(est) filter (where est>0))::numeric(14,0) avgest
       from a group by grouping sets((a.a,a.b),()))
   select jsonb_build_object('from',f1,'to',f2,'groups',(select count(*) from g where ga=0),'total',(select to_jsonb(g)-'a'-'b'-'ga' from g where ga=1),
     'rows',coalesce((select jsonb_agg(to_jsonb(z)-'ga') from (select * from g where ga=0 order by n desc,a,b limit 1000) z),'[]'::jsonb)));
end $f$;
revoke all on function public.crm_report_dim(text,crm_opportunities,text) from public, anon, authenticated;
revoke all on function public.crm_reports_own(jsonb) from public, anon;
grant execute on function public.crm_reports_own(jsonb) to authenticated;
