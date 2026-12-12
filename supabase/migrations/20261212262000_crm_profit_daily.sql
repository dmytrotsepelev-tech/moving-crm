-- Per-job profitability, nightly refresh.
-- Keys: CRM_INGEST_KEY_PROFIT (one-off copy, valid 6 hours) or CRM_INGEST_KEY_PROFIT_DAILY (the nightly copy that
-- runs in an open SmartMoving tab, tools/sm-profit-copy.js with window.__pfDaily). Both live in sm_private_settings.
-- Job list and months now come from sm_opportunities (refreshed from SmartMoving every few hours by sm-sync):
-- status 4 Booked, 10 Completed, 11 Closed.
create or replace function public.profit_key_ok(k text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select k is not null and exists(select 1 from sm_private_settings s where s.value=k and
    ((s.name='CRM_INGEST_KEY_PROFIT' and s.updated_at > now()-interval '6 hours') or s.name='CRM_INGEST_KEY_PROFIT_DAILY'))
$$;
revoke all on function public.profit_key_ok(text) from public, anon, authenticated;

create or replace function public.crm_ingest_profit(k text, rows jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0;
begin
  if not profit_key_ok(k) then raise exception 'bad key'; end if;
  insert into sm_profit_exp(opportunity_id, quote_number, totals, expenses, synced_at)
  select r->>'id', nullif(r->>'q','')::int, r->'t',
    coalesce((select jsonb_agg(jsonb_build_object('category',e->>'category','serviceType',e->>'serviceType','jobNumber',e->>'jobNumber',
        'claimNumber',e->>'claimNumber','description',e->>'description','isAutomatedExpense',coalesce((e->>'isAutomatedExpense')::boolean,false),
        'total',coalesce(nullif(e->>'total','')::numeric,0)) order by e->>'category', e->>'description')
      from jsonb_array_elements(case when jsonb_typeof(r->'e')='array' then r->'e' else '[]'::jsonb end) e),'[]'::jsonb), now()
  from jsonb_array_elements(rows) r
  where coalesce(r->>'id','') <> ''
  on conflict (opportunity_id) do update set quote_number=excluded.quote_number, totals=excluded.totals, expenses=excluded.expenses, synced_at=now();
  get diagnostics n = row_count;
  insert into sm_private_settings(name,value,updated_at) values ('PROFIT_LAST_COPY', now()::text, now())
    on conflict (name) do update set value=excluded.value, updated_at=now();
  return jsonb_build_object('saved', n);
end $$;

create or replace function public.crm_ingest_profit_ids(k text, since date default '2025-10-01')
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
begin
  if not profit_key_ok(k) then raise exception 'bad key'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',opportunity_id,'q',quote_number) order by service_date desc),'[]'::jsonb)
          from sm_opportunities where status in (4,10,11) and service_date >= since and service_date <= current_date + 1 and quote_number < 900000);
end $fn$;
grant execute on function public.crm_ingest_profit_ids(text, date) to anon, authenticated;

create or replace function public.crm_profit(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; ok boolean;
  q int := nullif(p->>'q','')::int; job jsonb; months jsonb; pl jsonb; last text;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active and u.role='admin'
      and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) into ok;
  if not ok then raise exception 'Admins only'; end if;
  select value into pl from crm_settings where key='profit_pl';
  select value into last from sm_private_settings where name='PROFIT_LAST_COPY';
  if q is not null then
    select jsonb_build_object('q',x.quote_number,'totals',x.totals,'expenses',x.expenses,'synced_at',x.synced_at,
             'month',to_char(o.service_date,'YYYY-MM'),'status',o.status)
      into job from sm_profit_exp x left join sm_opportunities o on o.opportunity_id=x.opportunity_id where x.quote_number=q;
  end if;
  with j as (select x.*, to_char(o.service_date,'YYYY-MM') m from sm_profit_exp x join sm_opportunities o on o.opportunity_id=x.opportunity_id
             where o.status in (10,11)),
  c as (select j.m, e->>'category' cat, sum((e->>'total')::numeric) t from j, jsonb_array_elements(coalesce(j.expenses,'[]')) e group by 1,2),
  mm as (select m, count(*) n, round(sum(coalesce((totals->>'revenue')::numeric,0)),2) rev, round(sum(coalesce((totals->>'expenses')::numeric,0)),2) ex from j group by 1)
  select coalesce(jsonb_object_agg(mm.m, jsonb_build_object('jobs',mm.n,'rev',mm.rev,'exp',mm.ex,
           'cat',(select coalesce(jsonb_object_agg(c.cat, round(c.t,2)),'{}'::jsonb) from c where c.m=mm.m))),'{}'::jsonb)
    into months from mm where mm.m is not null;
  return jsonb_build_object('pl',pl,'job',job,'months',months,'last_copy',last);
end $fn$;
revoke all on function public.crm_profit(jsonb) from public, anon;
grant execute on function public.crm_profit(jsonb) to authenticated;
