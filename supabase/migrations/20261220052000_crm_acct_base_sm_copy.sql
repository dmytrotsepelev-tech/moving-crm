-- crm_acct_base: use the fresh SmartMoving Accounting copy (sm_acct_jobs) for stage, billed amount and dates,
-- so CRM Accounting's Pending Finalize / Pending Close / Closed lists match SmartMoving. CRM's own Finalize/Close (crm_job_acct.stage)
-- still wins. Before: stage/bill came from sm_all_jobs_report (last copied Dec 14-15), so 16 jobs SM had finished showed as Pending Finalize.
CREATE OR REPLACE FUNCTION public.crm_acct_base(p_id uuid DEFAULT NULL::uuid, d1 date DEFAULT NULL::date, d2 date DEFAULT NULL::date)
 RETURNS TABLE(id uuid, quote_number integer, job_number text, customer_name text, phone text, email text, sales_rep text, service_date date, status text, stage text, move_type text, service_type text, est_total numeric, bill numeric, paid numeric, balance numeric, crew_names text, truck_names text, volume numeric, weight numeric, hours numeric, tips numeric, materials numeric, wages numeric, payroll numeric, crew_n integer, trucks_n integer, completed_at date, closed_at date, finalized_at timestamp with time zone, invoiced_at timestamp with time zone, wages_ood boolean)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  with b as (
    select o.*, r.*, s.*, a.stage a_stage, a.final a_final, a.weights a_weights, a.finalized_at a_fin, a.invoiced_at a_inv, a.wages_at a_wat,
      a.charges_at a_chg, pl.amt pay_amt,
      coalesce(nullif(a.final->>'final_total','')::numeric, s.s_inv, o.actual_total, r.act, o.est_total, 0) bill_v
    from crm_opportunities o
    left join lateral (
      select string_agg(x.job_number, ', ' order by x.job_number) jobs, sum(x.total_actual_cost) act,
        max(x.closed_at_utc) r_closed, max(x.completed_at_utc) r_completed, sum(x.weight) r_weight, sum(x.actual_time_hours) r_hours,
        sum(x.tip_amount) r_tips, sum(x.actual_materials_cost) r_materials, sum(x.wages) r_wages,
        string_agg(distinct nullif(trim(x.crew_member_names),''), ', ') r_crew, string_agg(distinct nullif(trim(x.truck_names),''), ', ') r_trucks,
        max(x.actual_number_of_crew)::int r_crew_n, max(x.actual_number_of_trucks)::int r_trucks_n
      from sm_all_jobs_report x where x.quote_number = o.quote_number and x.record_type = 'job') r on true
    left join lateral (
      select max(j.status) s_status, sum(nullif(j.row->>'invoiceAmount','')::numeric) s_inv,
        max(nullif(j.row->>'completedAtUtc','')::timestamptz) s_completed, max(nullif(j.row->>'closedAtUtc','')::timestamptz) s_closed,
        bool_and(coalesce((j.detail->>'isFinalized')::boolean, j.status = 'Closed')) s_fin, count(*) s_n
      from sm_acct_jobs j where j.quote_number = o.quote_number) s on true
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
      when b.s_status = 'Closed' then 'closed'
      when b.s_n > 0 and b.s_fin then case when b.bill_v - coalesce(b.payments_total,0) <= 0.005 then 'paid' else 'finalized' end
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
    coalesce(b.r_completed, (b.s_completed at time zone 'America/Los_Angeles')::date), coalesce(b.r_closed, (b.s_closed at time zone 'America/Los_Angeles')::date), b.a_fin, b.a_inv,
    (b.a_wat is not null and coalesce(b.pay_amt,0) <> 0 and (b.a_chg > b.a_wat or exists (select 1 from crm_payments x
      where x.opp_id = b.id and x.kind = 'tip' and not coalesce(x.voided,false) and x.created_at > b.a_wat)))
  from b;
$function$;
