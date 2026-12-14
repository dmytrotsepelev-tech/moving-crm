-- Accounting v4: rules like Smart Moving's Accounting module.
--  * Jobs tabs Pending Finalize / Pending Close / Closed / All, and the "Crew Wages Out of Date" filter
--    (a job's charges, time or tips changed after its crew wages were calculated).
--  * Account Balances: closed jobs that still owe money, with "Invoice Sent At".
--  * A closed job's wages can't be changed until the job is reopened. Reclosing can keep the original close date.
-- Safe to run more than once.

alter table public.crm_job_acct add column if not exists invoiced_at timestamptz;
alter table public.crm_job_acct add column if not exists wages_at timestamptz;
alter table public.crm_job_acct add column if not exists charges_at timestamptz;

-- Jobs that already have wages count as calculated now, so nothing is flagged out of date on day one.
update public.crm_job_acct a set wages_at = now()
 where a.wages_at is null and exists (select 1 from public.crm_opportunities o join public.pay_lines l
   on split_part(l.job_number,'-',1) = o.quote_number::text where o.id = a.opp_id);

drop function if exists public.crm_acct_base(uuid, date, date);
create function public.crm_acct_base(p_id uuid default null, d1 date default null, d2 date default null)
returns table(id uuid, quote_number integer, job_number text, customer_name text, phone text, email text, sales_rep text, service_date date,
  status text, stage text, move_type text, service_type text, est_total numeric, bill numeric, paid numeric, balance numeric, crew_names text,
  truck_names text, volume numeric, weight numeric, hours numeric, tips numeric, materials numeric, wages numeric, payroll numeric, crew_n integer,
  trucks_n integer, completed_at date, closed_at date, finalized_at timestamptz, invoiced_at timestamptz, wages_ood boolean)
language sql stable security definer set search_path = public as $$
  with b as (
    select o.*, r.*, a.stage a_stage, a.final a_final, a.weights a_weights, a.finalized_at a_fin, a.invoiced_at a_inv, a.wages_at a_wat,
      a.charges_at a_chg, pl.amt pay_amt,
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
    b.r_completed, b.r_closed, b.a_fin, b.a_inv,
    (b.a_wat is not null and coalesce(b.pay_amt,0) <> 0 and (b.a_chg > b.a_wat or exists (select 1 from crm_payments x
      where x.opp_id = b.id and x.kind = 'tip' and not coalesce(x.voided,false) and x.created_at > b.a_wat)))
  from b;
$$;
revoke all on function public.crm_acct_base(uuid, date, date) from public, anon, authenticated;
grant execute on function public.crm_acct_base(uuid, date, date) to service_role;

-- Is this job (job number like 17203-1, or a quote number) closed in Accounting?
create or replace function public.crm_acct_job_closed(p_job text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(p_job,'') <> '' and exists (select 1 from crm_opportunities o left join crm_job_acct a on a.opp_id = o.id
    where o.quote_number::text = split_part(p_job,'-',1)
      and coalesce(a.stage, case when o.status = 'closed' then 'closed' end) = 'closed');
$$;
-- Wages on this job were just (re)calculated or edited: they are up to date again.
create or replace function public.crm_acct_mark_wages(p_job text)
returns void language sql security definer set search_path = public as $$
  insert into crm_job_acct(opp_id) select o.id from crm_opportunities o where o.quote_number::text = split_part(coalesce(p_job,''),'-',1)
    on conflict (opp_id) do nothing;
  update crm_job_acct a set wages_at = now() from crm_opportunities o
   where o.id = a.opp_id and o.quote_number::text = split_part(coalesce(p_job,''),'-',1);
$$;
revoke all on function public.crm_acct_job_closed(text) from public, anon, authenticated;
revoke all on function public.crm_acct_mark_wages(text) from public, anon, authenticated;
grant execute on function public.crm_acct_job_closed(text) to service_role;
grant execute on function public.crm_acct_mark_wages(text) to service_role;

-- crm_acct: change the live function in place (each piece must be found exactly once, or nothing changes).
do $mig$
declare
  d text := replace(pg_get_functiondef('public.crm_acct(text,jsonb)'::regprocedure), chr(13), '');
  r text[][] := array[
    -- Jobs: Pending Close tab, Crew Wages Out of Date filter, balance filter
    array[$o$    t as (select * from f where tab = 'all' or stage = tab)$o$,
          $n$    t as (select * from f where (tab = 'all' or stage = tab or (tab = 'close' and stage in ('finalized','paid')))
             and (coalesce(p->>'wages','') <> 'ood' or wages_ood)
             and (coalesce(p->>'bal','') = '' or (p->>'bal' = 'due' and balance > 0.005) or (p->>'bal' = 'paid' and balance <= 0.005)))$n$],
    array[$o$'paid', count(*) filter (where stage='paid'), 'closed', count(*) filter (where stage='closed'), 'all', count(*)) from f),$o$,
          $n$'paid', count(*) filter (where stage='paid'), 'close', count(*) filter (where stage in ('finalized','paid')),
          'closed', count(*) filter (where stage='closed'), 'all', count(*), 'ood', count(*) filter (where wages_ood)) from f),
      'bal', (select jsonb_build_object('n', count(*), 'sum', coalesce(sum(x.balance),0)) from crm_acct_base() x where x.stage = 'closed' and x.balance > 0.005),$n$],
    -- Finalize: keep the close history; charges changed now; wages calculated now when asked
    array[$o$finalized_at = now(), finalized_by = me.name, closed_at = null, closed_by = null, updated_at = now(), updated_by = me.name$o$,
          $n$finalized_at = now(), finalized_by = me.name, charges_at = now(), updated_at = now(), updated_by = me.name$n$],
    array[$o$      perform crm_acct_gen_wages(v_id, true, me.name);
$o$,
          $n$      perform crm_acct_gen_wages(v_id, true, me.name);
      update crm_job_acct set wages_at = now() where opp_id = v_id;
$n$],
    -- Close / reclose: option to keep the original close date
    array[$o$closed_at = case when p->>'stage' = 'closed' then now() end, closed_by = case when p->>'stage' = 'closed' then me.name end,$o$,
          $n$closed_at = case when p->>'stage' = 'closed' then case when coalesce((p->>'keep_date')::boolean,false) and closed_at is not null then closed_at else now() end else closed_at end,
      closed_by = case when p->>'stage' = 'closed' then me.name else closed_by end,$n$],
    -- Invoice sent (printed, emailed or texted): shown as "Invoice Sent At" under Account Balances
    array[$o$  ------------------------------------------------------------------ account balances
$o$,
          $n$  elsif action = 'job_invoiced' then
    insert into crm_job_acct(opp_id) values (v_id) on conflict (opp_id) do nothing;
    update crm_job_acct set invoiced_at = now() where opp_id = v_id;
    return jsonb_build_object('ok', true, 'invoiced_at', now());

  ------------------------------------------------------------------ account balances
$n$],
    array[$o$      'total', (select count(*) from b),
      'aging',$o$,
          $n$      'total', (select count(*) from b),
      'sum', (select coalesce(sum(balance),0) from b),
      'aging',$n$],
    -- A closed job's wages can't change until it is reopened (like Smart Moving)
    array[$o$    if nullif(p->>'period_id','') is not null and exists (select 1 from pay_periods where id = (p->>'period_id')::uuid and status = 'closed') then$o$,
          $n$    if crm_acct_job_closed(v_job) or (v_id is not null and exists (select 1 from pay_lines l where l.id = v_id and crm_acct_job_closed(l.job_number))) then
      raise exception 'This job is closed. Reopen the job first to change its wages.';
    end if;
    if nullif(p->>'period_id','') is not null and exists (select 1 from pay_periods where id = (p->>'period_id')::uuid and status = 'closed') then$n$],
    array[$o$source = case when source = 'crm_auto' then 'crm' else source end
      where id = v_id;
    end if;
$o$,
          $n$source = case when source = 'crm_auto' then 'crm' else source end
      where id = v_id;
    end if;
    perform crm_acct_mark_wages(v_job);
$n$],
    array[$o$  elsif action = 'wage_del' then
$o$,
          $n$  elsif action = 'wage_del' then
    if exists (select 1 from pay_lines l where l.id = v_id and crm_acct_job_closed(l.job_number)) then
      raise exception 'This job is closed. Reopen the job first to change its wages.';
    end if;
$n$],
    array[$o$    return jsonb_build_object('added', crm_acct_gen_wages(v_id, coalesce((p->>'replace')::boolean,false), me.name));$o$,
          $n$    if crm_acct_job_closed((select quote_number::text from crm_opportunities where id = v_id)) then
      raise exception 'This job is closed. Reopen the job first to recalculate its wages.';
    end if;
    v_n := crm_acct_gen_wages(v_id, coalesce((p->>'replace')::boolean,false), me.name);
    insert into crm_job_acct(opp_id) values (v_id) on conflict (opp_id) do nothing;
    update crm_job_acct set wages_at = now() where opp_id = v_id;
    return jsonb_build_object('added', v_n);$n$]
  ];
  i int; n int; o text; nw text;
begin
  if position('job_invoiced' in d) > 0 then
    raise notice 'crm_acct already has the v4 changes';
    return;
  end if;
  for i in 1 .. array_length(r, 1) loop
    -- the SQL Editor can paste Windows line endings: compare without them
    o := replace(r[i][1], chr(13), ''); nw := replace(r[i][2], chr(13), '');
    n := (length(d) - length(replace(d, o, ''))) / length(o);
    if n <> 1 then raise exception 'Accounting v4: piece % found % times, nothing changed', i, n; end if;
    d := replace(d, o, nw);
  end loop;
  execute d;
end
$mig$;
