-- Read side of the SmartMoving Accounting archive + crew history (who worked each job, with phone numbers).
create or replace view crm_job_crew_v as
with sm as (
  select j.job_number, j.quote_number, j.job_date, coalesce(j.customer_name, j.row->>'customerName') customer_name,
         c->>'id' person_id, c->>'displayName' name, coalesce(c->>'roleName', c->>'accountingDepartment') role,
         'crew' kind, nullif(c->>'totalWages','')::numeric wages, c->>'timeOnJob' time_on_job, 'SmartMoving accounting' source
  from sm_acct_jobs j, jsonb_array_elements(case when jsonb_typeof(j.detail->'crewMembers')='array' then j.detail->'crewMembers' else '[]' end) c
  union all
  select j.job_number, j.quote_number, j.job_date, coalesce(j.customer_name, j.row->>'customerName'),
         c->>'id', c->>'displayName', coalesce(c->>'roleName','Sales'), 'sales', nullif(c->>'totalWages','')::numeric, null, 'SmartMoving accounting'
  from sm_acct_jobs j, jsonb_array_elements(case when jsonb_typeof(j.detail->'salesPeople')='array' then j.detail->'salesPeople' else '[]' end) c
),
pj as (  -- older payroll-sheet and dispatch copies, only where the SM accounting copy has nobody for that job
  select pc.job_number, pj.quote_number, pj.job_date, coalesce(nullif(pj.customer_name,''), (select x.customer_name from sm_acct_jobs x where x.job_number = pc.job_number limit 1)) customer_name, pm.id::text person_id, coalesce(pm.sm_name, pm.name) name,
         pm.role, case when pm.kind='sales' then 'sales' else 'crew' end kind, null::numeric wages, null::text time_on_job,
         case pc.source when 'sm_dispatch' then 'SmartMoving dispatch' else 'Payroll sheet' end source,
         pm.phone pm_phone
  from pay_job_crew pc join pay_jobs pj on pj.job_number = pc.job_number join pay_movers pm on pm.id = pc.mover_id
  where not exists (select 1 from sm where sm.job_number = pc.job_number and sm.kind = 'crew')
)
select s.job_number, s.quote_number, s.job_date, s.customer_name, s.person_id, s.name, s.role, s.kind, s.wages, s.time_on_job, s.source,
       coalesce(cm.mobile, cm.phone, pm.phone) phone, cm.email, cm.termination_date, (cm.id is not null and cm.termination_date is null) active
from sm s
left join sm_crew_members cm on cm.id = s.person_id
left join lateral (select m.phone from pay_movers m where coalesce(m.phone,'')<>'' and cm.id is null
   and (lower(m.sm_name)=lower(s.name) or lower(m.name)=lower(s.name) or m.sm_employee_id = s.person_id) limit 1) pm on true
union all
select p.job_number, p.quote_number, p.job_date, p.customer_name, p.person_id, p.name, p.role, p.kind, p.wages, p.time_on_job, p.source,
       coalesce(nullif(p.pm_phone,''), cm.mobile, cm.phone), cm.email, cm.termination_date, (cm.id is not null and cm.termination_date is null)
from pj p left join lateral (select * from sm_crew_members c where lower(c.display_name)=lower(p.name) limit 1) cm on true;
revoke all on crm_job_crew_v from anon, authenticated;

-- SM's left list: Pending Finalize (not finalized), Pending Close (finalized, not closed), Closed
create or replace function sm_acct_tab(st text, d jsonb) returns text language sql immutable as $$
  select case when st = 'Closed' or (d->>'closedAtUtc') is not null then 'closed'
              when coalesce((d->>'isFinalized')::boolean,false) then 'pc' else 'pf' end $$;

create or replace function crm_smacct(action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  me public.crm_users; is_admin boolean := false; res jsonb;
  lim int := least(greatest(coalesce((p->>'limit')::int,50),1),500);
  off int := greatest(coalesce((p->>'offset')::int,0),0);
  q text := nullif(trim(p->>'q'),'');
  d1 date := nullif(p->>'from','')::date; d2 date := nullif(p->>'to','')::date;
  digits text := regexp_replace(coalesce(p->>'q',''),'\D','','g');
begin
  if claims is null then is_admin := true;
  else
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list. Ask the owner to add you.'; end if;
    is_admin := me.role='admin';
  end if;
  if action in ('periods','period','dept','emp','crew','person') and not is_admin then
    raise exception 'Only an admin can open payroll and crew records.';
  end if;

  if action = 'info' then
    return jsonb_build_object('last_copy',(select value from sm_private_settings where name='ACCT_LAST_COPY'),
      'jobs',(select count(*) from sm_acct_jobs),'periods',(select count(*) from sm_payroll_periods),'crew',(select count(*) from sm_crew_members),
      'balances',(select count(*) from sm_acct_balances));

  elsif action = 'jobs' then
    with f as (select j.* from sm_acct_jobs j
      where (q is null or j.customer_name ilike '%'||q||'%' or j.job_number ilike q||'%' or j.quote_number::text = q)
        and (d1 is null or j.job_date >= d1) and (d2 is null or j.job_date <= d2)
        and (coalesce(p->>'status','') = '' or j.status = p->>'status')
        and (coalesce(p->>'tab','all') = 'all' or sm_acct_tab(j.status, j.detail) = p->>'tab'))
    select jsonb_build_object('total',(select count(*) from f),
      'billed',(select coalesce(sum((row->>'invoiceAmount')::numeric),0) from f),
      'counts',(select jsonb_object_agg(t,c) from (select sm_acct_tab(status,detail) t,count(*) c from sm_acct_jobs group by 1
                 union all select 'all',count(*) from sm_acct_jobs) s),
      'rows',coalesce((select jsonb_agg(x order by x->>'job_date', x->>'job_number') from (
         select jsonb_build_object('id',id,'opp',opportunity_id,'job_number',job_number,'quote',quote_number,'job_date',job_date,'status',status,
           'customer',customer_name,'type',row->>'type','billed',row->'invoiceAmount','subtotal',row->'subtotal','payments',row->'totalPayments',
           'hours',row->'totalHours','tips',row->'totalTips','completed',row->>'completedAtUtc','closed',row->>'closedAtUtc') x
         from f order by job_date, job_number limit lim offset off) z),'[]'::jsonb)) into res;
    return res;

  elsif action = 'job' then
    select jsonb_build_object('job',to_jsonb(j) - 'row' - 'detail','row',j.row,'detail',j.detail,
      'totals',(select o.totals from sm_acct_opp o where o.opportunity_id=j.opportunity_id),
      'siblings',(select jsonb_agg(jsonb_build_object('id',s.id,'job_number',s.job_number,'job_date',s.job_date) order by s.job_number) from sm_acct_jobs s where s.opportunity_id=j.opportunity_id),
      'crew',case when is_admin then (select jsonb_agg(to_jsonb(c) order by c.kind, c.name) from crm_job_crew_v c where c.job_number=j.job_number) else null end)
    into res from sm_acct_jobs j where j.id = p->>'id' or (p->>'id' is null and j.job_number = p->>'job_number') limit 1;
    return res;

  elsif action = 'balances' then
    with f as (select * from sm_acct_balances b where q is null or b.row->>'customerName' ilike '%'||q||'%' or b.quote_number::text=q)
    select jsonb_build_object('total',(select count(*) from f),'sum',(select coalesce(sum((row->>'balance')::numeric),0) from f),
      'rows',coalesce((select jsonb_agg(row order by (row->>'serviceDate') desc) from (select row from f order by row->>'serviceDate' desc limit lim offset off) z),'[]'::jsonb)) into res;
    return res;

  elsif action = 'periods' then
    with f as (select * from sm_payroll_periods x
      where (coalesce(p->>'year','')='' or extract(year from x.start_date)::text = p->>'year' or extract(year from x.end_date)::text = p->>'year')
        and (coalesce(p->>'status','')='' or (p->>'status'='open' and not x.is_closed) or (p->>'status'='closed' and x.is_closed)))
    select jsonb_build_object('total',(select count(*) from f),
      'years',(select jsonb_agg(distinct extract(year from start_date)::int) from sm_payroll_periods),
      'rows',coalesce((select jsonb_agg(row order by start_date desc) from (select row,start_date from f order by start_date desc limit lim offset off) z),'[]'::jsonb)) into res;
    return res;

  elsif action = 'period' then
    select jsonb_build_object('row',row,'stats',stats,'depts',depts) into res from sm_payroll_periods where id = p->>'id';
    return res;

  elsif action = 'dept' then
    select jsonb_build_object('period',(select row from sm_payroll_periods where id=d.period_id),'department',d.department,'stats',d.stats,'rows',d.rows)
    into res from sm_payroll_dept d where d.period_id = p->>'period' and d.department = p->>'dept';
    return res;

  elsif action = 'emp' then
    select jsonb_build_object('period',(select row from sm_payroll_periods where id=e.period_id),'name',e.employee_name,'stats',e.stats,'rows',e.rows,
      'contact',(select jsonb_build_object('mobile',c.mobile,'phone',c.phone,'email',c.email,'role',c.role,'hire_date',c.hire_date,'termination_date',c.termination_date) from sm_crew_members c where c.id=e.employee_id))
    into res from sm_payroll_emp e where e.period_id = p->>'period' and e.employee_id = p->>'emp';
    return res;

  elsif action = 'crew' then  -- search past jobs' crews: job #, quote, customer, crew name, phone digits, dates
    with f as (select * from crm_job_crew_v c
      where (q is null or c.job_number ilike q||'%' or c.quote_number::text = q or c.customer_name ilike '%'||q||'%' or c.name ilike '%'||q||'%'
             or (length(digits) >= 4 and regexp_replace(coalesce(c.phone,''),'\D','','g') like '%'||digits||'%'))
        and (d1 is null or c.job_date >= d1) and (d2 is null or c.job_date <= d2))
    select jsonb_build_object('total',(select count(*) from f),
      'rows',coalesce((select jsonb_agg(to_jsonb(z)) from (select * from f order by job_date desc nulls last, job_number, kind, name limit lim offset off) z),'[]'::jsonb)) into res;
    return res;

  elsif action = 'person' then  -- one person: contact + every job they worked
    select jsonb_build_object('contact',(select to_jsonb(c) - 'row' from sm_crew_members c where c.id = p->>'id'),
      'jobs',coalesce((select jsonb_agg(to_jsonb(v) order by v.job_date desc) from crm_job_crew_v v
         where v.person_id = p->>'id' or (p->>'id' is null and lower(v.name) = lower(p->>'name'))),'[]'::jsonb),
      'periods',coalesce((select jsonb_agg(jsonb_build_object('period',e.period_id,'description',pp.description,'start',pp.start_date,'stats',e.stats) order by pp.start_date desc)
         from sm_payroll_emp e join sm_payroll_periods pp on pp.id=e.period_id where e.employee_id = p->>'id'),'[]'::jsonb)) into res;
    return res;
  end if;
  raise exception 'unknown action %', action;
end $function$;
revoke all on function crm_smacct(text,jsonb) from public, anon;
grant execute on function crm_smacct(text,jsonb) to authenticated;
