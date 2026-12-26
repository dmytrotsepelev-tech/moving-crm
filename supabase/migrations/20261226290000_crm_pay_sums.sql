-- Payroll list columns like Smart Moving: hourly earnings, commissions, bonuses, lump payments, deductions, revenue per pay period (admins, read only)
create or replace function public.crm_pay_sums(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
declare me crm_users := crm_cs_me();
begin
  if coalesce(me.role,'') <> 'admin' then raise exception 'Only an admin can see payroll'; end if;
  return coalesce((select jsonb_object_agg(x.period_id, to_jsonb(x) - 'period_id') from (
    select l.period_id,
      coalesce(sum(l.amount) filter (where l.kind in ('labor','sales_hourly')),0) hourly,
      coalesce(sum(l.amount) filter (where l.kind in ('commission','sales_commission','sales_per_job')),0) commissions,
      coalesce(sum(l.amount) filter (where l.kind = 'bonus'),0) bonuses,
      coalesce(sum(l.amount) filter (where l.kind in ('flat','other','reimbursement','tip')),0) lump,
      coalesce(sum(l.amount) filter (where l.kind in ('deduction','advance')),0) deductions,
      (select coalesce(sum(coalesce(o.actual_total,o.est_total)),0) from crm_opportunities o
        where o.quote_number::text in (select distinct split_part(l2.job_number,'-',1) from pay_lines l2 where l2.period_id = l.period_id and l2.job_number is not null)) revenue
    from pay_lines l where l.period_id is not null group by l.period_id) x),'{}'::jsonb);
end $f$;
revoke all on function public.crm_pay_sums(jsonb) from public, anon;
grant execute on function public.crm_pay_sums(jsonb) to authenticated;
