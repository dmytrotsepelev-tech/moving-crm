-- Accounting module: Jobs (Pending / Finalized / Paid / Closed / All), Payroll pay periods, Account Balances.
-- Additive only: one new table (crm_job_acct) and new functions. Existing tables are read, and written only where
-- the accounting workflow owns the data (pay_periods, pay_lines, pay_payments, crm_opportunities.actual_total on finalize).

create table if not exists public.crm_job_acct (
  opp_id uuid primary key references public.crm_opportunities(id) on delete cascade,
  stage text check (stage in ('pending','finalized','closed')),
  final jsonb not null default '{}'::jsonb,   -- labor_hours, travel_hours, tips, deductions, trucks, crew, materials, gross, tare, net, final_total
  weights jsonb not null default '{}'::jsonb, -- gross, tare, net, ticket, scale
  truck jsonb not null default '{}'::jsonb,   -- start/end odometer, fuel, notes per truck
  notes text,
  finalized_at timestamptz, finalized_by text,
  closed_at timestamptz, closed_by text,
  updated_at timestamptz not null default now(), updated_by text
);
alter table public.crm_job_acct enable row level security;
revoke all on public.crm_job_acct from anon, authenticated;

-- One row per job (booked / completed / closed opportunity), with SmartMoving's own job report folded in.
-- Optional filters: one opportunity, or a range of job dates.
create index if not exists sm_all_jobs_report_quote_idx on public.sm_all_jobs_report (quote_number);
create index if not exists pay_lines_quote_idx on public.pay_lines ((split_part(job_number,'-',1)));
create index if not exists pay_lines_period_idx on public.pay_lines (period_id);
create index if not exists pay_job_crew_quote_idx on public.pay_job_crew ((split_part(job_number,'-',1)));

create or replace function public.crm_acct_base(p_id uuid default null, d1 date default null, d2 date default null)
returns table(id uuid, quote_number int, job_number text, customer_name text, phone text, email text, sales_rep text,
  service_date date, status text, stage text, move_type text, service_type text, est_total numeric, bill numeric,
  paid numeric, balance numeric, crew_names text, truck_names text, volume numeric, weight numeric, hours numeric,
  tips numeric, materials numeric, wages numeric, payroll numeric, crew_n int, trucks_n int,
  completed_at date, closed_at date, finalized_at timestamptz)
language sql stable security definer set search_path = public as $$
  with b as (
    select o.*, r.*, a.stage a_stage, a.final a_final, a.weights a_weights, a.finalized_at a_fin, pl.amt pay_amt,
      coalesce(nullif(a.final->>'final_total','')::numeric, o.actual_total, r.act, o.est_total, 0) bill_v
    from crm_opportunities o
    left join lateral (
      select string_agg(x.job_number, ', ' order by x.job_number) jobs, sum(x.total_actual_cost) act,
        max(x.closed_at_utc) r_closed, max(x.completed_at_utc) r_completed, sum(x.weight) r_weight, sum(x.actual_time_hours) r_hours,
        sum(x.tip_amount) r_tips, sum(x.actual_materials_cost) r_materials, sum(x.wages) r_wages,
        string_agg(distinct nullif(trim(x.crew_member_names),''), ', ') r_crew, string_agg(distinct nullif(trim(x.truck_names),''), ', ') r_trucks,
        max(x.actual_number_of_crew)::int r_crew_n, max(x.actual_number_of_trucks)::int r_trucks_n
      from sm_all_jobs_report x where x.quote_number = o.quote_number and x.record_type = 'job') r on true
    left join crm_job_acct a on a.opp_id = o.id
    left join lateral (
      select sum(l.amount) amt from pay_lines l
      where split_part(l.job_number,'-',1) = o.quote_number::text and l.job_number ~ '^\d+-\d+$') pl on true
    where o.status in ('booked','completed','closed') and (p_id is null or o.id = p_id)
      and (d1 is null or o.service_date >= d1) and (d2 is null or o.service_date <= d2))
  select b.id, b.quote_number, coalesce(b.jobs, b.quote_number || '-1'), b.customer_name, b.phone, b.email, b.sales_rep,
    b.service_date, b.status,
    case
      when b.a_stage = 'closed' then 'closed'
      when b.a_stage = 'finalized' then case when b.bill_v - coalesce(b.payments_total,0) <= 0.005 then 'paid' else 'finalized' end
      when b.a_stage = 'pending' then 'pending'
      when b.status = 'closed' then 'closed'
      when b.status = 'completed' and b.r_completed is not null
        then case when b.bill_v - coalesce(b.payments_total,0) <= 0.005 then 'paid' else 'finalized' end
      when b.service_date <= (now() at time zone 'America/Los_Angeles')::date then 'pending'
      else 'upcoming' end,
    b.move_type, b.service_type, b.est_total, b.bill_v, coalesce(b.payments_total,0), b.bill_v - coalesce(b.payments_total,0),
    coalesce(b.crew_names, b.r_crew), coalesce(b.truck_names, b.r_trucks), b.volume,
    coalesce(nullif(b.a_weights->>'net','')::numeric, nullif(b.a_final->>'net','')::numeric, b.r_weight),
    coalesce(nullif(b.a_final->>'labor_hours','')::numeric, b.r_hours, b.est_hours),
    coalesce(nullif(b.a_final->>'tips','')::numeric, b.r_tips, 0),
    coalesce(nullif(b.a_final->>'materials','')::numeric, b.r_materials, 0),
    b.r_wages, coalesce(b.pay_amt, 0),
    coalesce(nullif(b.a_final->>'crew','')::int, b.r_crew_n, b.crew), coalesce(nullif(b.a_final->>'trucks','')::int, b.r_trucks_n, b.trucks),
    b.r_completed, b.r_closed, b.a_fin
  from b;
$$;

-- Crew on a job: dispatch crew names, SmartMoving's crew list, and anyone already holding a wage line.
create or replace function public.crm_acct_job_crew(v_opp uuid)
returns table(mover_id uuid, name text, role text, hourly_rate numeric, source text)
language sql stable security definer set search_path = public as $$
  with o as (select * from crm_opportunities where id = v_opp),
  names as (
    select distinct lower(trim(n)) n, 'dispatch' src from o, unnest(string_to_array(coalesce(o.crew_names,''), ',')) n where trim(n) <> ''
    union
    select distinct lower(trim(n)), 'smartmoving' from o join sm_all_jobs_report r on r.quote_number = o.quote_number and r.record_type = 'job',
      unnest(string_to_array(coalesce(r.crew_member_names,''), ',')) n where trim(n) <> ''),
  m as (
    (select distinct on (pm.id) pm.id, pm.name, pm.role, pm.hourly_rate, nm.src
    from names nm join pay_movers pm on pm.kind = 'crew' and (lower(trim(pm.name)) = nm.n or lower(trim(pm.sm_name)) = nm.n
      or nm.n = any (select lower(trim(a)) from unnest(coalesce(pm.aliases, '{}'::text[])) a))
    order by pm.id, (pm.status = 'Active') desc)
    union all
    select pm.id, pm.name, pm.role, pm.hourly_rate, 'smartmoving'
    from o join pay_job_crew jc on split_part(jc.job_number,'-',1) = o.quote_number::text join pay_movers pm on pm.id = jc.mover_id
    union all
    select pm.id, pm.name, pm.role, pm.hourly_rate, 'wages'
    from o join pay_lines l on l.job_number ~ '^\d+-\d+$' and split_part(l.job_number,'-',1) = o.quote_number::text
    join pay_movers pm on pm.id = l.mover_id where pm.kind = 'crew')
  select distinct on (id) id, name, role, hourly_rate, src from m order by id, src;
$$;

-- Crew wages for one job, following the pay rules: billable hours at each mover's rate; trip/travel time to the
-- driver or foreman; 20% materials commission to the driver; tips split evenly. Movers who already have wage
-- lines on the job are left alone unless p_replace, which only removes lines this function made earlier.
create or replace function public.crm_acct_gen_wages(v_opp uuid, p_replace boolean default false, by_name text default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  j record; c record; v_period uuid; v_job text; n int := 0; v_drv uuid; v_crew int; v_travel numeric; v_fin jsonb;
begin
  select * into j from crm_acct_base(v_opp) b;
  if not found then raise exception 'Job not found'; end if;
  v_job := split_part(j.job_number, ',', 1);
  select coalesce(final,'{}'::jsonb) into v_fin from crm_job_acct where opp_id = v_opp;
  v_travel := coalesce(nullif(v_fin->>'travel_hours','')::numeric, 0);
  select id into v_period from pay_periods where period_type = 'crew_biweekly' and j.service_date between start_date and end_date
    order by start_date desc limit 1;
  if p_replace then
    delete from pay_lines where source = 'crm_auto' and job_number = v_job;
  end if;
  select count(*) into v_crew from crm_acct_job_crew(v_opp);
  if v_crew = 0 then return 0; end if;
  select mover_id into v_drv from crm_acct_job_crew(v_opp)
    order by case when role ilike '%driver%' then 0 when role ilike '%foreman%' then 1 else 2 end, name limit 1;
  if not exists (select 1 from crm_acct_job_crew(v_opp) where mover_id = v_drv and (role ilike '%driver%' or role ilike '%foreman%')) then
    v_drv := null;
  end if;
  for c in select * from crm_acct_job_crew(v_opp) loop
    if exists (select 1 from pay_lines where job_number = v_job and mover_id = c.mover_id) then continue; end if;
    if coalesce(j.hours,0) > 0 then
      insert into pay_lines(period_id, mover_id, job_number, work_date, kind, hours, rate, amount, description, source, source_ref)
      values (v_period, c.mover_id, v_job, j.service_date, 'labor', j.hours, coalesce(c.hourly_rate,0),
        round(j.hours * coalesce(c.hourly_rate,0), 2), 'Hourly Wage', 'crm_auto', by_name);
      n := n + 1;
    end if;
    if c.mover_id = v_drv and v_travel > 0 then
      insert into pay_lines(period_id, mover_id, job_number, work_date, kind, hours, rate, amount, description, source, source_ref)
      values (v_period, c.mover_id, v_job, j.service_date, 'labor', v_travel, coalesce(c.hourly_rate,0),
        round(v_travel * coalesce(c.hourly_rate,0), 2), 'Hourly Wage - Trip/Travel Time', 'crm_auto', by_name);
      n := n + 1;
    end if;
    if c.mover_id = v_drv and coalesce(j.materials,0) > 0 then
      insert into pay_lines(period_id, mover_id, job_number, work_date, kind, rate, amount, description, source, source_ref)
      values (v_period, c.mover_id, v_job, j.service_date, 'commission', 20, round(j.materials * 0.20, 2), 'Materials Commission (20%)', 'crm_auto', by_name);
      n := n + 1;
    end if;
    if coalesce(j.tips,0) > 0 then
      insert into pay_lines(period_id, mover_id, job_number, work_date, kind, amount, description, source, source_ref)
      values (v_period, c.mover_id, v_job, j.service_date, 'tip', round(j.tips / v_crew, 2), 'Tip (split ' || v_crew || ' ways)', 'crm_auto', by_name);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

create or replace function public.crm_acct(action text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  me public.crm_users;
  is_admin boolean := false;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  res jsonb;
  v_id uuid := nullif(p->>'id','')::uuid;
  lim int := least(greatest(coalesce((p->>'limit')::int,50),1),200);
  off int := greatest(coalesce((p->>'offset')::int,0),0);
  q text := nullif(trim(p->>'q'),'');
  d1 date := nullif(p->>'from','')::date;
  d2 date := nullif(p->>'to','')::date;
  tab text := coalesce(nullif(p->>'tab',''),'pending');
  per public.pay_periods;
  v_job text; v_n int; v_bill numeric;
begin
  if claims is null then
    is_admin := true; me.name := coalesce(nullif(p->>'by',''),'Admin'); me.role := 'admin';
  else
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list. Ask the owner to add you.'; end if;
    is_admin := me.role='admin';
  end if;
  -- payroll is for the owner and admins only
  if (action like 'period%' or action like 'wage%' or action like 'mover%') and not is_admin then
    raise exception 'Only an admin can open payroll.';
  end if;

  ------------------------------------------------------------------ jobs
  if action = 'jobs' then
    with b as (select * from crm_acct_base(null, d1, d2) x where x.stage <> 'upcoming'),
    f as (select * from b where (q is null or customer_name ilike '%'||q||'%' or quote_number::text = q or job_number ilike q||'%'
           or crew_names ilike '%'||q||'%' or sales_rep ilike '%'||q||'%')),
    t as (select * from f where tab = 'all' or stage = tab)
    select jsonb_build_object(
      'counts', (select jsonb_build_object('pending', count(*) filter (where stage='pending'), 'finalized', count(*) filter (where stage='finalized'),
          'paid', count(*) filter (where stage='paid'), 'closed', count(*) filter (where stage='closed'), 'all', count(*)) from f),
      'total', (select count(*) from t),
      'sums', (select jsonb_build_object('bill', coalesce(sum(bill),0), 'paid', coalesce(sum(paid),0), 'balance', coalesce(sum(greatest(balance,0)),0),
          'payroll', coalesce(sum(payroll),0), 'tips', coalesce(sum(tips),0)) from t),
      'rows', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from t
          order by case when tab = 'pending' then service_date end asc nulls last, service_date desc nulls last, quote_number desc
          limit lim offset off) x), '[]'::jsonb))
    into res;
    return res;

  elsif action = 'job' then
    select jsonb_build_object(
      'job', (select to_jsonb(b) from crm_acct_base(v_id) b),
      'opp', (select to_jsonb(o) - 'signature' - 'signed_doc' - 'estimate' from crm_opportunities o where o.id = v_id),
      'estimate', (select o.estimate from crm_opportunities o where o.id = v_id),
      'acct', (select to_jsonb(a) from crm_job_acct a where a.opp_id = v_id),
      'sm_jobs', coalesce((select jsonb_agg(to_jsonb(r) order by r.job_number) from sm_all_jobs_report r join crm_opportunities o on o.quote_number = r.quote_number
          where o.id = v_id and r.record_type = 'job'), '[]'::jsonb),
      'payments', coalesce((select jsonb_agg(to_jsonb(x) order by x.paid_at) from crm_payments x where x.opp_id = v_id and not coalesce(x.voided,false)), '[]'::jsonb),
      'crew', case when is_admin then coalesce((select jsonb_agg(to_jsonb(c)) from crm_acct_job_crew(v_id) c), '[]'::jsonb) end,
      'wages', case when is_admin then coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'mover_id',l.mover_id,'name',m.name,'role',m.role,'kind',l.kind,
          'hours',l.hours,'rate',l.rate,'amount',l.amount,'description',l.description,'work_date',l.work_date,'job_number',l.job_number,
          'period_id',l.period_id,'period',pp.label,'source',l.source) order by m.name, l.kind)
          from pay_lines l join pay_movers m on m.id = l.mover_id left join pay_periods pp on pp.id = l.period_id
          join crm_opportunities o on o.id = v_id
          where l.job_number ~ '^\d+-\d+$' and split_part(l.job_number,'-',1) = o.quote_number::text), '[]'::jsonb) end,
      'movers', case when is_admin then coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'role',role,'kind',kind,'rate',hourly_rate,'status',status) order by kind, name)
          from pay_movers where coalesce(status,'Active') ilike 'active'), '[]'::jsonb) end,
      'periods', case when is_admin then coalesce((select jsonb_agg(x order by x.start_date desc) from (select id, label, status, start_date, end_date, period_type
          from pay_periods order by start_date desc limit 12) x), '[]'::jsonb) end)
    into res;
    if res->'job' is null or res->'job' = 'null'::jsonb then raise exception 'Job not found'; end if;
    return res;

  elsif action = 'job_save' then
    insert into crm_job_acct(opp_id) values (v_id) on conflict (opp_id) do nothing;
    update crm_job_acct set
      notes = case when p ? 'notes' then p->>'notes' else notes end,
      weights = case when p ? 'weights' then coalesce(p->'weights','{}'::jsonb) else weights end,
      truck = case when p ? 'truck' then coalesce(p->'truck','{}'::jsonb) else truck end,
      updated_at = now(), updated_by = me.name
    where opp_id = v_id;
    return crm_acct('job', jsonb_build_object('id', v_id, 'by', me.name));

  elsif action = 'job_finalize' then
    v_bill := nullif(p->'final'->>'final_total','')::numeric;
    insert into crm_job_acct(opp_id) values (v_id) on conflict (opp_id) do nothing;
    update crm_job_acct set stage = 'finalized', final = coalesce(p->'final','{}'::jsonb),
      weights = case when nullif(p->'final'->>'net','') is not null
        then weights || jsonb_build_object('gross', p->'final'->'gross', 'tare', p->'final'->'tare', 'net', p->'final'->'net') else weights end,
      finalized_at = now(), finalized_by = me.name, closed_at = null, closed_by = null, updated_at = now(), updated_by = me.name
    where opp_id = v_id;
    if v_bill is not null then
      update crm_opportunities set actual_total = v_bill, updated_at = now() where id = v_id;
    end if;
    update crm_opportunities set status = 'completed', updated_at = now() where id = v_id and status = 'booked';
    if coalesce((p->>'wages')::boolean, true) and is_admin then
      perform crm_acct_gen_wages(v_id, true, me.name);
    end if;
    return crm_acct('job', jsonb_build_object('id', v_id, 'by', me.name));

  elsif action = 'job_stage' then
    if p->>'stage' not in ('pending','finalized','closed') then raise exception 'Unknown stage'; end if;
    insert into crm_job_acct(opp_id) values (v_id) on conflict (opp_id) do nothing;
    update crm_job_acct set stage = p->>'stage',
      closed_at = case when p->>'stage' = 'closed' then now() end, closed_by = case when p->>'stage' = 'closed' then me.name end,
      finalized_at = case when p->>'stage' = 'pending' then null else finalized_at end,
      updated_at = now(), updated_by = me.name
    where opp_id = v_id;
    return crm_acct('job', jsonb_build_object('id', v_id, 'by', me.name));

  ------------------------------------------------------------------ account balances
  elsif action = 'balances' then
    with b as (select x.*, (today - x.service_date) age from crm_acct_base() x
        where x.balance > 0.005 and x.stage in ('closed','finalized') and (coalesce((p->>'open')::boolean,false) or x.stage = 'closed')
          and (q is null or x.customer_name ilike '%'||q||'%' or x.quote_number::text = q or x.phone ilike '%'||q||'%'))
    select jsonb_build_object(
      'total', (select count(*) from b),
      'aging', (select jsonb_build_object('d30', coalesce(sum(balance) filter (where age <= 30),0), 'd60', coalesce(sum(balance) filter (where age between 31 and 60),0),
          'd90', coalesce(sum(balance) filter (where age between 61 and 90),0), 'd90p', coalesce(sum(balance) filter (where age > 90),0),
          'all', coalesce(sum(balance),0), 'customers', count(distinct coalesce(phone, customer_name))) from b),
      'rows', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from b order by
          case when p->>'sort' = 'balance' then -balance end, service_date desc limit lim offset off) x), '[]'::jsonb))
    into res;
    return res;

  ------------------------------------------------------------------ payroll
  elsif action = 'periods' then
    with pg as (select pp.* from pay_periods pp where (p->>'type' is null or pp.period_type = p->>'type') order by pp.start_date desc limit lim offset off),
    jb as (select service_date from crm_acct_base(null, (select min(start_date) from pg), (select max(end_date) from pg)) where stage <> 'upcoming')
    select jsonb_build_object('rows', coalesce((select jsonb_agg(x order by x.start_date desc) from (
      select pp.*, (select count(distinct l.mover_id) from pay_lines l where l.period_id = pp.id) people,
        (select coalesce(sum(l.amount),0) from pay_lines l where l.period_id = pp.id) total,
        (select coalesce(sum(x.amount),0) from pay_payments x where x.period_id = pp.id) paid,
        (select count(*) from jb where jb.service_date between pp.start_date and pp.end_date) jobs
      from pg pp) x), '[]'::jsonb),
      'total', (select count(*) from pay_periods pp where (p->>'type' is null or pp.period_type = p->>'type')))
    into res;
    return res;

  elsif action = 'period_save' then
    if nullif(p->>'start_date','') is null or nullif(p->>'end_date','') is null then raise exception 'Enter the first and last day of the pay period.'; end if;
    if (p->>'end_date')::date < (p->>'start_date')::date then raise exception 'The last day is before the first day.'; end if;
    if v_id is null then
      insert into pay_periods(period_type, start_date, end_date, payday, status, label, notes)
      values (coalesce(nullif(p->>'period_type',''),'crew_biweekly'), (p->>'start_date')::date, (p->>'end_date')::date, nullif(p->>'payday','')::date,
        'open', coalesce(nullif(trim(p->>'label'),''), to_char((p->>'start_date')::date,'MM/DD')||'-'||to_char((p->>'end_date')::date,'MM/DD/YYYY')), nullif(p->>'notes',''))
      returning id into v_id;
    else
      update pay_periods set period_type = coalesce(nullif(p->>'period_type',''), period_type), start_date = (p->>'start_date')::date, end_date = (p->>'end_date')::date,
        payday = nullif(p->>'payday','')::date, label = coalesce(nullif(trim(p->>'label'),''), label), notes = nullif(p->>'notes',''),
        status = coalesce(nullif(p->>'status',''), status)
      where id = v_id;
    end if;
    return jsonb_build_object('id', v_id);

  elsif action = 'period_status' then
    update pay_periods set status = case when p->>'status' = 'closed' then 'closed' else 'open' end where id = v_id;
    return crm_acct('period', jsonb_build_object('id', v_id, 'by', me.name));

  elsif action = 'period_del' then
    if exists (select 1 from pay_lines where period_id = v_id) or exists (select 1 from pay_payments where period_id = v_id) then
      raise exception 'This pay period has wages or payments. Remove them first.';
    end if;
    delete from pay_periods where id = v_id;
    return jsonb_build_object('ok', true);

  elsif action = 'period_pull' then
    -- bring every job in the period, with its dispatch crew, into payroll
    select * into per from pay_periods where id = v_id;
    if not found then raise exception 'Pay period not found'; end if;
    if per.status = 'closed' then raise exception 'This pay period is closed. Reopen it first.'; end if;
    v_n := 0;
    for v_job in select b.id::text from crm_acct_base(null, per.start_date, per.end_date) b where b.stage <> 'upcoming' loop
      v_n := v_n + crm_acct_gen_wages(v_job::uuid, false, me.name);
    end loop;
    update pay_lines l set period_id = v_id
     where l.period_id is null and l.work_date between per.start_date and per.end_date
       and exists (select 1 from pay_movers m where m.id = l.mover_id and m.kind = 'crew');
    return crm_acct('period', jsonb_build_object('id', v_id, 'by', me.name)) || jsonb_build_object('added', v_n);

  elsif action = 'period' then
    select * into per from pay_periods where id = v_id;
    if not found then raise exception 'Pay period not found'; end if;
    with jobs as (select * from crm_acct_base(null, per.start_date, per.end_date) b where b.stage <> 'upcoming'),
    lines as (select l.*, m.name, m.role, m.kind mkind, m.hourly_rate mrate, o.customer_name
      from pay_lines l join pay_movers m on m.id = l.mover_id
      left join crm_opportunities o on l.job_number ~ '^\d+-\d+$' and o.quote_number = split_part(l.job_number,'-',1)::int
      where l.period_id = v_id),
    pays as (select x.*, m.name from pay_payments x join pay_movers m on m.id = x.mover_id where x.period_id = v_id)
    select jsonb_build_object(
      'period', to_jsonb(per),
      'jobs', coalesce((select jsonb_agg(to_jsonb(j) || jsonb_build_object(
          'period_wages', (select coalesce(sum(amount),0) from lines l where split_part(l.job_number,'-',1) = j.quote_number::text),
          'wage_people', (select count(distinct mover_id) from lines l where split_part(l.job_number,'-',1) = j.quote_number::text))
          order by j.service_date, j.quote_number) from jobs j), '[]'::jsonb),
      'lines', coalesce((select jsonb_agg(jsonb_build_object('id',id,'mover_id',mover_id,'name',name,'role',role,'mkind',mkind,'job_number',job_number,
          'customer_name',customer_name,'work_date',work_date,'kind',kind,'hours',hours,'rate',rate,'amount',amount,'description',description,'source',source))
          from lines), '[]'::jsonb),
      'payments', coalesce((select jsonb_agg(to_jsonb(x) order by x.paid_on) from pays x), '[]'::jsonb),
      'movers', coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'role',role,'kind',kind,'rate',hourly_rate,'status',status) order by kind, name)
          from pay_movers where coalesce(status,'Active') ilike 'active' or id in (select mover_id from lines)), '[]'::jsonb),
      'sales', coalesce((select jsonb_agg(x order by x.revenue desc) from (
          select coalesce(sales_rep,'(Unassigned)') rep, count(*) jobs, sum(bill) revenue, sum(paid) collected, sum(payroll) crew_pay
          from jobs group by 1) x), '[]'::jsonb),
      'trucks', coalesce((select jsonb_agg(x order by x.truck) from (
          select trim(t) truck, count(*) jobs, sum(j.bill) revenue, sum(j.hours) hours, sum(j.volume) volume, sum(j.weight) weight, sum(j.payroll) crew_pay
          from jobs j, unnest(string_to_array(coalesce(j.truck_names,'(No truck)'), ',')) t where trim(t) <> '' group by 1) x), '[]'::jsonb))
    into res;
    return res;

  elsif action = 'wage_save' then
    if nullif(p->>'mover_id','') is null then raise exception 'Choose who the wage is for.'; end if;
    v_job := nullif(trim(p->>'job_number'),'');
    if v_job ~ '^\d+$' then v_job := v_job || '-1'; end if;
    if nullif(p->>'period_id','') is not null and exists (select 1 from pay_periods where id = (p->>'period_id')::uuid and status = 'closed') then
      raise exception 'This pay period is closed. Reopen it first.';
    end if;
    if p->>'kind' in ('deduction','advance') and nullif(p->>'amount','') is not null then
      p := p || jsonb_build_object('amount', -abs((p->>'amount')::numeric));
    end if;
    if v_id is null then
      insert into pay_lines(period_id, mover_id, job_number, work_date, kind, hours, rate, amount, description, source, source_ref)
      values (nullif(p->>'period_id','')::uuid, (p->>'mover_id')::uuid, v_job, nullif(p->>'work_date','')::date, coalesce(nullif(p->>'kind',''),'other'),
        nullif(p->>'hours','')::numeric, nullif(p->>'rate','')::numeric,
        coalesce(nullif(p->>'amount','')::numeric, round(coalesce(nullif(p->>'hours','')::numeric,0) * coalesce(nullif(p->>'rate','')::numeric,0), 2)),
        nullif(p->>'description',''), 'crm', me.name)
      returning id into v_id;
    else
      update pay_lines set period_id = nullif(p->>'period_id','')::uuid, mover_id = (p->>'mover_id')::uuid, job_number = v_job,
        work_date = nullif(p->>'work_date','')::date, kind = coalesce(nullif(p->>'kind',''), kind), hours = nullif(p->>'hours','')::numeric,
        rate = nullif(p->>'rate','')::numeric,
        amount = coalesce(nullif(p->>'amount','')::numeric, round(coalesce(nullif(p->>'hours','')::numeric,0) * coalesce(nullif(p->>'rate','')::numeric,0), 2)),
        description = nullif(p->>'description',''), source = case when source = 'crm_auto' then 'crm' else source end
      where id = v_id;
    end if;
    return jsonb_build_object('id', v_id);

  elsif action = 'wage_del' then
    if exists (select 1 from pay_lines l join pay_periods pp on pp.id = l.period_id where l.id = v_id and pp.status = 'closed') then
      raise exception 'This pay period is closed. Reopen it first.';
    end if;
    delete from pay_lines where id = v_id;
    return jsonb_build_object('ok', true);

  elsif action = 'wage_gen' then
    return jsonb_build_object('added', crm_acct_gen_wages(v_id, coalesce((p->>'replace')::boolean,false), me.name));

  elsif action = 'mover_pay' then
    if nullif(p->>'mover_id','') is null or nullif(p->>'amount','') is null then raise exception 'Choose a person and an amount.'; end if;
    insert into pay_payments(mover_id, period_id, paid_on, amount, method, note, source, source_ref)
    values ((p->>'mover_id')::uuid, nullif(p->>'period_id','')::uuid, coalesce(nullif(p->>'paid_on','')::date, today), (p->>'amount')::numeric,
      nullif(p->>'method',''), nullif(p->>'note',''), 'crm', me.name);
    return jsonb_build_object('ok', true);

  elsif action = 'mover_pay_del' then
    delete from pay_payments where id = v_id;
    return jsonb_build_object('ok', true);
  end if;

  raise exception 'Unknown accounting action: %', action;
end $$;

revoke all on function public.crm_acct_base(uuid, date, date) from public, anon, authenticated;
revoke all on function public.crm_acct_job_crew(uuid) from public, anon, authenticated;
revoke all on function public.crm_acct_gen_wages(uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.crm_acct(text, jsonb) from public, anon;
grant execute on function public.crm_acct(text, jsonb) to authenticated, service_role;
