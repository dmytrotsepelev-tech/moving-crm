-- Accounting like SmartMoving: safer wages, pay periods and closed jobs; job list search, sorting and upcoming jobs.
-- Each function is changed in place: every text to replace must be found exactly once, or nothing is changed.
create or replace function pg_temp.crm_patch(fn regprocedure, pairs text[]) returns void language plpgsql as $p$
declare d text := replace(pg_get_functiondef(fn), chr(13), ''); i int; a text; b text;
begin
  for i in 1 .. array_length(pairs, 1) loop
    a := replace(pairs[i][1], chr(13), ''); b := replace(pairs[i][2], chr(13), '');
    if (length(d) - length(replace(d, a, ''))) <> length(a) then
      raise exception '% part % was not found exactly once', fn, i;
    end if;
    d := replace(d, a, b);
  end loop;
  execute d;
end $p$;

-- a job reopened in the CRM stays open even when SmartMoving's copy says Closed
select pg_temp.crm_patch('public.crm_acct_base(uuid,date,date)'::regprocedure, array[
  array[$a$      when b.s_status = 'Closed' then 'closed'$a$,
        $a$      when b.a_stage = 'pending' then 'pending'
      when b.s_status = 'Closed' then 'closed'$a$],
  array[$a$      when b.s_n > 0 and b.s_fin then case when b.bill_v - coalesce(b.payments_total,0) <= 0.005 then 'paid' else 'finalized' end
      when b.a_stage = 'pending' then 'pending'$a$,
        $a$      when b.s_n > 0 and b.s_fin then case when b.bill_v - coalesce(b.payments_total,0) <= 0.005 then 'paid' else 'finalized' end$a$]]);

-- closed means what the Accounting lists show as Closed, also when it was closed in SmartMoving
create or replace function public.crm_acct_job_closed(p_job text) returns boolean
 language sql stable security definer set search_path to 'public' as $function$
  select coalesce(p_job,'') <> '' and exists (select 1 from crm_opportunities o, lateral crm_acct_base(o.id) b
    where o.quote_number::text = split_part(p_job,'-',1) and b.stage = 'closed');
$function$;

-- adding a wage by hand does not hide that the job's charges changed after the wages were made
create or replace function public.crm_acct_mark_wages(p_job text) returns void
 language sql security definer set search_path to 'public' as $function$
  insert into crm_job_acct(opp_id) select o.id from crm_opportunities o where o.quote_number::text = split_part(coalesce(p_job,''),'-',1)
    on conflict (opp_id) do nothing;
  update crm_job_acct a set wages_at = now() from crm_opportunities o
   where o.id = a.opp_id and a.wages_at is null and o.quote_number::text = split_part(coalesce(p_job,''),'-',1);
$function$;

-- wages: closed pay periods are never touched; a deduction or a tip on the job no longer blocks a person's hourly wage
select pg_temp.crm_patch('public.crm_acct_gen_wages(uuid,boolean,text)'::regprocedure, array[
  array[$a$v_travel numeric; v_fin jsonb;$a$, $a$v_travel numeric; v_fin jsonb; v_tips numeric; v_tipped boolean; v_left int;$a$],
  array[$a$  if p_replace then
    delete$a$, $a$  if exists (select 1 from pay_periods where id = v_period and status = 'closed')
    or exists (select 1 from pay_lines l join pay_periods pp on pp.id = l.period_id where l.job_number = v_job and l.source = 'crm_auto' and pp.status = 'closed') then
    return 0;
  end if;
  if p_replace then
    delete$a$],
  array[$a$  for c in select * from crm_acct_job_crew(v_opp) loop
    if exists (select 1 from pay_lines where job_number = v_job and mover_id = c.mover_id) then continue; end if;
    if coalesce(coalesce($a$, $a$  -- the tip on the final bill or the tips paid, whichever is more; tips already given out by hand are left as they are
  v_tips := greatest(coalesce(j.tips,0), coalesce((select sum(x.amount) from crm_payments x where x.opp_id = v_opp and x.kind = 'tip' and not coalesce(x.voided,false)),0));
  v_tipped := exists (select 1 from pay_lines where job_number = v_job and kind = 'tip');
  v_left := v_crew;
  for c in select * from crm_acct_job_crew(v_opp) loop
    v_left := v_left - 1;
    if not p_replace and exists (select 1 from pay_lines where job_number = v_job and mover_id = c.mover_id and kind not in ('deduction','advance')) then continue; end if;
    if not v_tipped and v_tips > 0 then
      insert into pay_lines(period_id, mover_id, job_number, work_date, kind, amount, description, source, source_ref)
      values (v_period, c.mover_id, v_job, j.service_date, 'tip',
        case when v_left = v_crew - 1 then v_tips - round(v_tips / v_crew, 2) * (v_crew - 1) else round(v_tips / v_crew, 2) end,
        'Tip (split ' || v_crew || ' ways)', 'crm_auto', by_name);
      n := n + 1;
    end if;
    if exists (select 1 from pay_lines where job_number = v_job and mover_id = c.mover_id and kind in ('labor','travel','drive','commission','flat')) then continue; end if;
    if coalesce(coalesce($a$],
  array[$a$    if coalesce(j.tips,0) > 0 then
      insert into pay_lines(period_id, mover_id, job_number, work_date, kind, amount, description, source, source_ref)
      values (v_period, c.mover_id, v_job, j.service_date, 'tip', round(j.tips / v_crew, 2), 'Tip (split ' || v_crew || ' ways)', 'crm_auto', by_name);
      n := n + 1;
    end if;
$a$, '']]);

select pg_temp.crm_patch('public.crm_acct(text,jsonb)'::regprocedure, array[
  -- lists: upcoming jobs under All, search by phone and email, sorting across all pages
  array[$a$from crm_acct_base(null, d1, d2) x where x.stage <> 'upcoming'),
    f as$a$, $a$from crm_acct_base(null, d1, d2) x),
    f as$a$],
  array[$a$           or crew_names ilike '%'||q||'%' or sales_rep ilike '%'||q||'%')),$a$,
        $a$           or crew_names ilike '%'||q||'%' or sales_rep ilike '%'||q||'%' or email ilike '%'||q||'%'
           or (length(regexp_replace(q,'\D','','g')) >= 4 and q ~ '^[-+() .0-9]+$' and regexp_replace(coalesce(phone,''),'\D','','g') like '%'||regexp_replace(q,'\D','','g')||'%'))),$a$],
  array[$a$          order by case when tab = 'pending' then service_date end asc nulls last,$a$,
        $a$          order by
            case when p->>'dir' = 'asc' then case p->>'sort' when 'name' then lower(customer_name) when 'type' then lower(coalesce(service_type, move_type)) end end asc nulls last,
            case when p->>'dir' = 'desc' then case p->>'sort' when 'name' then lower(customer_name) when 'type' then lower(coalesce(service_type, move_type)) end end desc nulls last,
            case when p->>'dir' = 'asc' then case p->>'sort' when 'bill' then bill when 'job' then quote_number when 'date' then service_date - date '2000-01-01' end end asc nulls last,
            case when p->>'dir' = 'desc' then case p->>'sort' when 'bill' then bill when 'job' then quote_number when 'date' then service_date - date '2000-01-01' end end desc nulls last,
            case when tab = 'pending' then service_date end asc nulls last,$a$],
  -- Finalize: not on a closed job; wages count as made only when they were
  array[$a$    v_bill := nullif(p->'final'->>'final_total','')::numeric;$a$,
        $a$    if exists (select 1 from crm_acct_base(v_id) b where b.stage = 'closed') then
      raise exception 'This job is closed. Reopen the job first to finalize it again.';
    end if;
    v_bill := nullif(p->'final'->>'final_total','')::numeric;$a$],
  array[$a$      perform crm_acct_gen_wages(v_id, true, me.name);
      update crm_job_acct set wages_at = now() where opp_id = v_id;$a$,
        $a$      if crm_acct_gen_wages(v_id, true, me.name) > 0 then
        update crm_job_acct set wages_at = now() where opp_id = v_id;
      end if;$a$],
  -- pay periods of one type cannot share days
  array[$a$    if v_id is null then
      insert into pay_periods($a$,
        $a$    select * into per from pay_periods x where x.period_type = coalesce(nullif(p->>'period_type',''), (select y.period_type from pay_periods y where y.id = v_id), 'crew_biweekly')
        and x.id is distinct from v_id and x.start_date <= (p->>'end_date')::date and x.end_date >= (p->>'start_date')::date
        and not exists (select 1 from pay_periods y where y.id = v_id and y.start_date = (p->>'start_date')::date and y.end_date = (p->>'end_date')::date)
      order by x.start_date desc limit 1;
    if found then
      raise exception 'These dates overlap the pay period % to %. Choose other dates.', to_char(per.start_date,'MM/DD/YYYY'), to_char(per.end_date,'MM/DD/YYYY');
    end if;
    if v_id is null then
      insert into pay_periods($a$],
  array[$a$    if per.status = 'closed' then raise exception 'This pay period is closed. Reopen it first.'; end if;
    v_n := 0;$a$,
        $a$    if per.status = 'closed' then raise exception 'This pay period is closed. Reopen it first.'; end if;
    if per.period_type <> 'crew_biweekly' then raise exception 'Crew wages belong in a crew pay period, not in a sales period.'; end if;
    v_n := 0;$a$],
  -- wages added or changed by hand
  array[$a$    if p->>'kind' in ('deduction','advance') and nullif(p->>'amount','') is not null then$a$,
        $a$    if v_id is not null and exists (select 1 from pay_lines l join pay_periods pp on pp.id = l.period_id where l.id = v_id and pp.status = 'closed') then
      raise exception 'This wage is in a closed pay period. Reopen the pay period first.';
    end if;
    if v_job is not null then
      insert into pay_jobs(job_number, quote_number, job_date, customer_name, notes)
        select v_job, o.quote_number, o.service_date, o.customer_name, 'Added by the CRM' from crm_opportunities o
         where v_job ~ '^\d+-\d+$' and o.quote_number::text = split_part(v_job,'-',1) limit 1
        on conflict (job_number) do nothing;
      if not exists (select 1 from pay_jobs x where x.job_number = v_job) then raise exception 'There is no job %.', v_job; end if;
    end if;
    if p->>'kind' in ('deduction','advance') and nullif(p->>'amount','') is not null then$a$],
  array[$a$    v_n := crm_acct_gen_wages(v_id, coalesce((p->>'replace')::boolean,false), me.name);
    insert into crm_job_acct(opp_id)$a$,
        $a$    if exists (select 1 from crm_opportunities o join pay_periods pp on pp.period_type = 'crew_biweekly' and pp.status = 'closed'
        and o.service_date between pp.start_date and pp.end_date where o.id = v_id
        and pp.start_date = (select max(z.start_date) from pay_periods z where z.period_type = 'crew_biweekly' and o.service_date between z.start_date and z.end_date)) then
      raise exception 'This job is in a closed pay period. Reopen the pay period first.';
    end if;
    v_n := crm_acct_gen_wages(v_id, coalesce((p->>'replace')::boolean,false), me.name);
    insert into crm_job_acct(opp_id)$a$],
  array[$a$    delete from pay_payments where id = v_id;$a$,
        $a$    if exists (select 1 from pay_payments x join pay_periods pp on pp.id = x.period_id where x.id = v_id and pp.status = 'closed') then
      raise exception 'This pay period is closed. Reopen it first.';
    end if;
    delete from pay_payments where id = v_id;$a$]]);

-- payroll list: tips are their own amount, not part of Lump Payments
select pg_temp.crm_patch('public.crm_pay_sums(jsonb)'::regprocedure, array[
  array[$a$l.kind in ('flat','other','reimbursement','tip')),0) lump,$a$,
        $a$l.kind in ('flat','other','reimbursement')),0) lump,
      coalesce(sum(l.amount) filter (where l.kind = 'tip'),0) tips,$a$]]);
