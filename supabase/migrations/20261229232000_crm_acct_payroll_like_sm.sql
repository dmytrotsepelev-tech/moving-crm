-- Crew and Sales Payroll on the job's Accounting page work like Smart Moving:
-- a role per person per job, pay rates per role, one-person recalculation, crew fixed at Finalize, sales commission.
alter table pay_movers add column if not exists pay_rates jsonb;    -- crew: {"helper":18,"foreman":20,"driver":22}; sales: {"comm_pct":4}
alter table crm_job_acct add column if not exists crew jsonb;       -- {"list":{mover:role},"roles":{mover:role},"add":[..],"out":[..],"stale":{mover:true},"sales":[..],"sales_out":[..]}
alter table crm_job_acct add column if not exists sales_base numeric; -- the amount the sales commission was calculated on

create or replace function crm_acct_role_key(r text) returns text language sql immutable as $$
  select case when r ilike '%driver%' then 'driver' when r ilike '%foreman%' or r ilike '%lead%' then 'foreman' else 'helper' end $$;

-- $ an hour for a person in a role: the person's own rate for that role, their usual rate, or the rate in Pay Rules
create or replace function crm_acct_rate(p_mover uuid, p_role text) returns numeric language sql stable security definer set search_path to 'public' as $$
  with r as (select coalesce((select value from crm_settings where key = 'payrules'),'{}'::jsonb) v),
  x as (select nullif(m.pay_rates->>p_role,'')::numeric own, m.hourly_rate usual, crm_acct_role_key(m.role) = p_role same,
      nullif(nullif(r.v->>p_role,'')::numeric,0) rule, coalesce((r.v->>'own')::boolean, true) use_own from pay_movers m, r where m.id = p_mover)
  select case when not use_own and rule is not null then rule else coalesce(own, case when same then usual end, rule, usual) end from x $$;

-- the crew of a job for payroll. The role: chosen in Accounting, else as finalized, else the place in Dispatch, else the person's usual role.
create or replace function crm_acct_pay_crew(v_opp uuid)
returns table(mover_id uuid, name text, role text, hourly_rate numeric, source text, usual_role text, rates jsonb, stale boolean)
language sql stable security definer set search_path to 'public' as $$
  with a as (select coalesce((select crew from crm_job_acct where opp_id = v_opp),'{}'::jsonb) c),
  o as (select * from crm_opportunities where id = v_opp),
  paid as (select distinct l.mover_id id from o join pay_lines l on l.job_number ~ '^\d+-\d+$' and split_part(l.job_number,'-',1) = o.quote_number::text
    join pay_movers m on m.id = l.mover_id and m.kind = 'crew'),
  ids as (
    select k::uuid id, 'finalized' src, 1 ord from a, jsonb_object_keys(coalesce(a.c->'list','{}'::jsonb)) k
    union all select j.mover_id, j.source, 2 from a, crm_acct_job_crew(v_opp) j where a.c->'list' is null
    union all select k::uuid, 'added', 3 from a, jsonb_array_elements_text(coalesce(a.c->'add','[]'::jsonb)) k
    union all select id, 'wages', 4 from paid),
  u as (select distinct on (id) id, src from ids where id in (select id from paid) or not (select coalesce(a.c->'out','[]'::jsonb) from a) ? id::text order by id, ord),
  disp as (select distinct on (mid) mid, rk from (
      select coalesce((select m.id from pay_movers m where m.sm_employee_id = r.id limit 1), crm_mover_by_name(r.name)) mid, z.rk, z.n
      from o join crm_dispatch_days d on d.day = o.service_date, jsonb_each(d.jobs) jb, jsonb_array_elements(d.slots) s,
        lateral (values ('dr','driver',1),('fm','foreman',2),('mb','helper',3)) z(k, rk, n), jsonb_array_elements_text(coalesce(s->z.k,'[]'::jsonb)) pid
        join crm_dispatch_resources r on r.id = pid
      where jb.value->>'opp' = v_opp::text and s->>'id' = jb.value->>'slot') q where mid is not null order by mid, n),
  f as (select m.*, u.src, coalesce(a.c->'roles'->>(m.id::text), a.c->'list'->>(m.id::text), disp.rk, crm_acct_role_key(m.role)) rk,
      coalesce((a.c->'stale'->>(m.id::text))::boolean, false) st
    from u join pay_movers m on m.id = u.id cross join a left join disp on disp.mid = m.id)
  select f.id, f.name, case f.rk when 'driver' then 'Driver' when 'foreman' then 'Crew Foreman' else 'Crew Member' end,
    crm_acct_rate(f.id, f.rk), f.src, f.role, coalesce(f.pay_rates,'{}'::jsonb), f.st from f $$;

-- Finalize fixes who worked the job and in which role, like Smart Moving: later changes in Dispatch do not change payroll. Reset lets go of it.
create or replace function crm_acct_crew_fix() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.stage = 'pending' then
    if new.crew ? 'list' then new.crew := new.crew - 'list'; end if;
  elsif new.stage = 'finalized' and old.stage is distinct from 'closed' and not coalesce(new.crew,'{}'::jsonb) ? 'list' and old.stage is distinct from 'finalized' then
    new.crew := coalesce(new.crew,'{}'::jsonb) || coalesce((select jsonb_build_object('list', jsonb_object_agg(c.mover_id, crm_acct_role_key(c.role)))
      from crm_acct_pay_crew(new.opp_id) c having count(*) > 0), '{}'::jsonb);
  end if;
  return new;
end $$;
do $do$ begin
  if not exists (select 1 from pg_trigger where tgname = 'crm_acct_crew_fix') then
    create trigger crm_acct_crew_fix before update of stage on crm_job_acct for each row execute function crm_acct_crew_fix();
  end if;
end $do$;

-- Crew wages of one job. Wages entered or edited by hand are never touched here; only what the CRM calculated is calculated again.
create or replace function crm_acct_gen_wages_v2(v_opp uuid, p_replace boolean, by_name text, p_mover uuid)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  j record; c record; v_period uuid; v_job text; n int := 0; v_drv uuid; v_crew int; v_travel numeric; v_fin jsonb; v_tips numeric; v_tip_n int; v_i int := 0; v_share numeric; v_amt numeric;
  r jsonb; v_h numeric; v_had jsonb; v_free boolean; v_pct numeric; v_all_tips boolean; v_mover_tips boolean;
begin
  select * into j from crm_acct_base(v_opp) b;
  if not found then raise exception 'Job not found'; end if;
  v_job := split_part(j.job_number, ',', 1);
  select coalesce(final,'{}'::jsonb) into v_fin from crm_job_acct where opp_id = v_opp;
  r := '{"travel":"driver","mat_pct":20,"min_hours":0}'::jsonb || coalesce((select value from crm_settings where key = 'payrules'),'{}'::jsonb);
  v_travel := coalesce(nullif(v_fin->>'travel_hours','')::numeric, 0);
  v_pct := coalesce(nullif(r->>'mat_pct','')::numeric, 0);
  select id into v_period from pay_periods where period_type = 'crew_biweekly' and j.service_date between start_date and end_date order by start_date desc limit 1;
  if exists (select 1 from pay_periods where id = v_period and status = 'closed')
    or exists (select 1 from pay_lines l join pay_periods pp on pp.id = l.period_id where l.job_number = v_job and l.source = 'crm_auto' and pp.status = 'closed') then
    return 0;
  end if;
  -- what the CRM had calculated for each person, before it is calculated again
  select coalesce(jsonb_object_agg(q.k, true),'{}'::jsonb) into v_had from (
    select distinct l.mover_id || ':' || case when l.kind = 'labor' and l.description ~* 'travel|trip' then 'travel' else l.kind end k
    from pay_lines l where l.job_number = v_job and l.source = 'crm_auto' and l.kind not like 'sales%') q;
  if p_replace then
    delete from pay_lines where source = 'crm_auto' and job_number = v_job and kind not like 'sales%' and (p_mover is null or mover_id = p_mover);
  end if;
  select count(*) into v_crew from crm_acct_pay_crew(v_opp);
  if v_crew = 0 then return 0; end if;
  insert into pay_jobs(job_number, quote_number, job_date, customer_name, billed_hours, notes)
  values (v_job, j.quote_number, j.service_date, j.customer_name, j.hours, 'Added by the CRM') on conflict (job_number) do nothing;
  select x.mover_id into v_drv from crm_acct_pay_crew(v_opp) x where crm_acct_role_key(x.role) <> 'helper'
    order by case crm_acct_role_key(x.role) when 'driver' then 0 else 1 end, x.name limit 1;
  -- tips: the tip on the final bill or the tips paid, whichever is more, split evenly.
  -- A tip given by hand stays; what is left of the tips is split between the others.
  v_tips := greatest(coalesce(j.tips,0), coalesce((select sum(x.amount) from crm_payments x where x.opp_id = v_opp and x.kind = 'tip' and not coalesce(x.voided,false)),0));
  v_all_tips := case when p_replace then exists (select 1 from pay_lines where job_number = v_job and kind = 'tip' and source not in ('crm','crm_auto'))
    else exists (select 1 from pay_lines where job_number = v_job and kind = 'tip') end;
  v_tips := greatest(0, v_tips - coalesce((select sum(amount) from pay_lines where job_number = v_job and kind = 'tip' and source = 'crm'),0));
  select count(*) into v_tip_n from crm_acct_pay_crew(v_opp) x where not exists (select 1 from pay_lines l where l.job_number = v_job and l.kind = 'tip' and l.source = 'crm' and l.mover_id = x.mover_id);
  v_share := case when v_tip_n > 0 then round(v_tips / v_tip_n, 2) else 0 end;
  for c in select * from crm_acct_pay_crew(v_opp) x order by x.name, x.mover_id loop
    v_mover_tips := exists (select 1 from pay_lines where job_number = v_job and kind = 'tip' and source = 'crm' and mover_id = c.mover_id);
    if not v_mover_tips then v_i := v_i + 1; end if;
    if p_mover is not null and c.mover_id <> p_mover then continue; end if;
    if not p_replace and exists (select 1 from pay_lines where job_number = v_job and mover_id = c.mover_id and kind not in ('deduction','advance')) then continue; end if;
    if not v_all_tips and not v_mover_tips and v_tips > 0 then
      v_amt := case when v_i = 1 then v_tips - v_share * (v_tip_n - 1) else v_share end;
      insert into pay_lines(period_id, mover_id, job_number, work_date, kind, amount, description, source, source_ref)
      values (v_period, c.mover_id, v_job, j.service_date, 'tip', v_amt, 'Tip (split ' || v_tip_n || ' ways)', 'crm_auto', by_name);
      n := n + 1;
    end if;
    -- pay entered by hand takes the place of the calculated pay, except the parts the CRM had calculated next to it
    v_free := not exists (select 1 from pay_lines where job_number = v_job and mover_id = c.mover_id and kind in ('labor','travel','drive','commission','flat'));
    v_h := coalesce((select greatest(0, nullif(x->>'hours','')::numeric - coalesce(nullif(v_fin->>'deduct_hours','')::numeric,0))
      from jsonb_array_elements(crm_crew_clock(v_opp)) x where x->>'mover_id' = c.mover_id::text limit 1), j.hours);
    if v_h > 0 then v_h := greatest(v_h, coalesce(nullif(r->>'min_hours','')::numeric,0)); end if;
    if coalesce(v_h,0) > 0 and (v_free or v_had ? (c.mover_id || ':labor')) then
      insert into pay_lines(period_id, mover_id, job_number, work_date, kind, hours, rate, amount, description, source, source_ref)
      values (v_period, c.mover_id, v_job, j.service_date, 'labor', v_h, coalesce(c.hourly_rate,0), round(v_h * coalesce(c.hourly_rate,0), 2), 'Hourly Wage', 'crm_auto', by_name);
      n := n + 1;
    end if;
    if v_travel > 0 and (c.mover_id = v_drv or r->>'travel' = 'all' or (r->>'travel' = 'lead' and crm_acct_role_key(c.role) <> 'helper')) and (v_free or v_had ? (c.mover_id || ':travel'))  then
      insert into pay_lines(period_id, mover_id, job_number, work_date, kind, hours, rate, amount, description, source, source_ref)
      values (v_period, c.mover_id, v_job, j.service_date, 'labor', v_travel, coalesce(c.hourly_rate,0), round(v_travel * coalesce(c.hourly_rate,0), 2), 'Hourly Wage - Trip/Travel Time', 'crm_auto', by_name);
      n := n + 1;
    end if;
    if c.mover_id = v_drv and coalesce(j.materials,0) > 0 and v_pct > 0 and (v_free or v_had ? (c.mover_id || ':commission')) then
      insert into pay_lines(period_id, mover_id, job_number, work_date, kind, rate, amount, description, source, source_ref)
      values (v_period, c.mover_id, v_job, j.service_date, 'commission', v_pct, round(j.materials * v_pct / 100, 2), 'Materials Commission (' || trim_scale(v_pct) || '%)', 'crm_auto', by_name);
      n := n + 1;
    end if;
  end loop;
  if p_replace then
    update crm_job_acct set crew = case when p_mover is null then crew - 'stale' else crew #- array['stale', p_mover::text] end where opp_id = v_opp and crew ? 'stale';
  end if;
  return n;
end $$;

-- the old name keeps working for Finalize and the pay period page
create or replace function public.crm_acct_gen_wages(v_opp uuid, p_replace boolean default false, by_name text default null::text)
returns integer language sql security definer set search_path to 'public' as $$ select crm_acct_gen_wages_v2(v_opp, p_replace, by_name, null::uuid) $$;

-- what a commission is paid on, as Smart Moving: the charges less the discounts, without tax, card fees and tips
create or replace function crm_acct_sales_base(v_opp uuid) returns numeric language sql stable security definer set search_path to 'public' as $$
  select round(b.bill - coalesce((select sum(coalesce(nullif(l->>'amount','')::numeric,0)) from crm_job_acct a, jsonb_array_elements(case when jsonb_typeof(a.final->'lines') = 'array' then a.final->'lines' else '[]'::jsonb end) l
    where a.opp_id = v_opp and l->>'name' ~* '^((sales )?tax(es)?|(credit )?card (processing )?fees?)$'),0), 2) from crm_acct_base(v_opp) b $$;

create or replace function crm_acct_sales_people(v_opp uuid) returns table(mover_id uuid, name text, rates jsonb) language sql stable security definer set search_path to 'public' as $$
  with a as (select coalesce((select crew from crm_job_acct where opp_id = v_opp),'{}'::jsonb) c), o as (select * from crm_opportunities where id = v_opp),
  paid as (select distinct l.mover_id id from o join pay_lines l on l.job_number ~ '^\d+-\d+$' and split_part(l.job_number,'-',1) = o.quote_number::text and l.kind like 'sales%'),
  u as (select id from paid
    union select k::uuid from a, jsonb_array_elements_text(coalesce(a.c->'sales','[]'::jsonb)) k
    union select x.id from (select m.id from o join pay_movers m on m.kind = 'sales' and coalesce(m.status,'Active') ilike 'active' and nullif(trim(o.sales_rep),'') is not null
        and (lower(trim(m.name)) = lower(trim(o.sales_rep)) or lower(trim(m.sm_name)) = lower(trim(o.sales_rep))
          or lower(trim(o.sales_rep)) = any (select lower(trim(z)) from unnest(coalesce(m.aliases,'{}'::text[])) z)) limit 1) x
      where not exists (select 1 from paid) and not (select coalesce(a.c->'sales_out','[]'::jsonb) from a) ? x.id::text)
  select m.id, m.name, coalesce(m.pay_rates,'{}'::jsonb) from u join pay_movers m on m.id = u.id $$;

-- Sales commission of one job. p_est: the first time (Finalize) it is paid on the estimate, as Smart Moving does; Recalculate uses the invoice.
create or replace function crm_acct_gen_sales(v_opp uuid, p_est boolean, by_name text, p_mover uuid)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare j record; c record; v_job text; v_per uuid; v_base numeric; v_n int; n int := 0; v_pct numeric;
begin
  select * into j from crm_acct_base(v_opp) b;
  if not found then raise exception 'Job not found'; end if;
  v_job := split_part(j.job_number, ',', 1);
  if p_est and exists (select 1 from pay_lines l where split_part(l.job_number,'-',1) = j.quote_number::text and l.kind like 'sales%') then return 0; end if;
  select count(*) into v_n from crm_acct_sales_people(v_opp);
  if v_n = 0 then return 0; end if;
  v_base := case when p_est and coalesce(j.est_total,0) > 0 then j.est_total else crm_acct_sales_base(v_opp) end;
  select id into v_per from pay_periods where j.service_date between start_date and end_date and period_type in ('sales_month','crew_biweekly')
    order by (period_type = 'sales_month') desc, start_date desc limit 1;
  if exists (select 1 from pay_periods where id = v_per and status = 'closed')
    or exists (select 1 from pay_lines l join pay_periods pp on pp.id = l.period_id where l.job_number = v_job and l.source = 'crm_auto' and l.kind like 'sales%' and pp.status = 'closed') then
    if p_est then return 0; end if;
    raise exception 'The sales wages of this job are in a closed pay period. Reopen the pay period first.';
  end if;
  insert into pay_jobs(job_number, quote_number, job_date, customer_name, billed_hours, notes)
  values (v_job, j.quote_number, j.service_date, j.customer_name, j.hours, 'Added by the CRM') on conflict (job_number) do nothing;
  for c in select * from crm_acct_sales_people(v_opp) x order by x.name loop
    if p_mover is not null and c.mover_id <> p_mover then continue; end if;
    if exists (select 1 from pay_lines l where split_part(l.job_number,'-',1) = j.quote_number::text and l.kind = 'sales_commission' and l.mover_id = c.mover_id and l.source <> 'crm_auto') then continue; end if;
    -- two sales people on one job share the commission, it is never paid twice
    v_pct := round(coalesce(nullif(c.rates->>'comm_pct','')::numeric, 4) / v_n, 4);
    if v_pct <= 0 or v_base <= 0 then continue; end if;
    update pay_lines set period_id = v_per, work_date = j.service_date, rate = v_pct / 100, amount = round(v_base * v_pct / 100, 2), source_ref = by_name,
      description = 'Commission - Invoice Subtotal (base $' || to_char(v_base,'FM999999990.00') || ' @ ' || trim_scale(v_pct) || '%)'
     where source = 'crm_auto' and kind = 'sales_commission' and job_number = v_job and mover_id = c.mover_id;
    if found then n := n + 1; continue; end if;
    insert into pay_lines(period_id, mover_id, job_number, work_date, kind, rate, amount, description, source, source_ref)
    values (v_per, c.mover_id, v_job, j.service_date, 'sales_commission', v_pct / 100, round(v_base * v_pct / 100, 2),
      'Commission - Invoice Subtotal (base $' || to_char(v_base,'FM999999990.00') || ' @ ' || trim_scale(v_pct) || '%)', 'crm_auto', by_name);
    n := n + 1;
  end loop;
  if p_mover is null or v_n = 1 then update crm_job_acct set sales_base = v_base where opp_id = v_opp; end if;
  return n;
end $$;

-- the first sales wage entered by hand is measured against the bill of that moment
create or replace function crm_acct_mark_sales(p_job text) returns void language sql security definer set search_path to 'public' as $$
  insert into crm_job_acct(opp_id) select o.id from crm_opportunities o where o.quote_number::text = split_part(coalesce(p_job,''),'-',1) on conflict (opp_id) do nothing;
  update crm_job_acct a set sales_base = crm_acct_sales_base(o.id) from crm_opportunities o
   where o.id = a.opp_id and a.sales_base is null and o.quote_number::text = split_part(coalesce(p_job,''),'-',1); $$;

-- after the last wage is removed there is nothing left to be out of date
create or replace function crm_acct_unmark(p_job text) returns void language sql security definer set search_path to 'public' as $$
  update crm_job_acct a set
    wages_at = case when exists (select 1 from pay_lines l where split_part(l.job_number,'-',1) = o.quote_number::text and l.kind not like 'sales%') then a.wages_at end,
    sales_base = case when exists (select 1 from pay_lines l where split_part(l.job_number,'-',1) = o.quote_number::text and l.kind like 'sales%') then a.sales_base end
  from crm_opportunities o where o.id = a.opp_id and o.quote_number::text = split_part(coalesce(p_job,''),'-',1) $$;

-- wages made before their pay period existed go into it when it is created
create or replace function crm_acct_attach_wages(p_period uuid) returns void language sql security definer set search_path to 'public' as $$
  update pay_lines l set period_id = p.id from pay_periods p
   where p.id = p_period and l.period_id is null and l.job_number is not null and l.work_date between p.start_date and p.end_date
     and case when p.period_type = 'sales_month' then l.kind like 'sales%'
       else l.kind not like 'sales%' or not exists (select 1 from pay_periods s where s.period_type = 'sales_month' and l.work_date between s.start_date and s.end_date) end $$;

create or replace function crm_acct_payx(v_opp uuid) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('sales', coalesce((select jsonb_agg(to_jsonb(s) order by s.name) from crm_acct_sales_people(v_opp) s),'[]'::jsonb),
    'sales_ood', coalesce((select a.sales_base is not null and abs(a.sales_base - crm_acct_sales_base(v_opp)) > 0.005 and exists (select 1 from pay_lines l, crm_opportunities o
        where o.id = v_opp and split_part(l.job_number,'-',1) = o.quote_number::text and l.kind = 'sales_commission') from crm_job_acct a where a.opp_id = v_opp), false)) $$;

-- Add Crew, Remove, the role list, Add Sales, Pay Rates and the sales Recalculate. Called only by crm_acct, which lets admins in.
create or replace function crm_acct_payroll(v_opp uuid, p jsonb, by_name text) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_op text := p->>'op'; m uuid := nullif(p->>'mover_id','')::uuid; c jsonb; v_had boolean; v_k text; v_role text; x numeric;
begin
  if v_op = 'rates' then
    if not exists (select 1 from pay_movers where id = m) then raise exception 'Person not found.'; end if;
    for v_k in select jsonb_object_keys(p->'rates') loop
      if v_k not in ('helper','foreman','driver','comm_pct') then raise exception 'Unknown rate'; end if;
      x := nullif(p->'rates'->>v_k,'')::numeric;
      if x < 0 or x > case when v_k = 'comm_pct' then 100 else 1000 end then raise exception 'This rate does not look right.'; end if;
    end loop;
    update pay_movers set pay_rates = jsonb_strip_nulls(coalesce(pay_rates,'{}'::jsonb) || (p->'rates')),
      hourly_rate = case when kind = 'crew' then coalesce(nullif(p->'rates'->>crm_acct_role_key(role),'')::numeric, hourly_rate) else hourly_rate end where id = m;
    return jsonb_build_object('ok', true);
  end if;
  if crm_acct_job_closed((select quote_number::text from crm_opportunities where id = v_opp)) then
    raise exception 'This job is closed. Reopen the job first to change its wages.';
  end if;
  insert into crm_job_acct(opp_id) values (v_opp) on conflict (opp_id) do nothing;
  if v_op = 'sales_gen' then return jsonb_build_object('added', crm_acct_gen_sales(v_opp, false, by_name, m)); end if;
  if not exists (select 1 from pay_movers where id = m) then raise exception 'Choose a person.'; end if;
  select coalesce(crew,'{}'::jsonb), wages_at is not null into c, v_had from crm_job_acct where opp_id = v_opp for update;
  if v_op in ('add','role') then
    v_role := p->>'role';
    if v_role not in ('driver','foreman','helper') then raise exception 'Choose a role.'; end if;
    if v_op = 'add' and exists (select 1 from crm_acct_pay_crew(v_opp) z where z.mover_id = m) then raise exception 'This person is already on the crew of this job.'; end if;
    c := c || jsonb_build_object('roles', coalesce(c->'roles','{}'::jsonb) || jsonb_build_object(m::text, v_role));
    if v_op = 'add' then c := c || jsonb_build_object('add', coalesce(c->'add','[]'::jsonb) || to_jsonb(m::text), 'out', coalesce(c->'out','[]'::jsonb) - m::text);
    elsif exists (select 1 from pay_lines l, crm_opportunities o where o.id = v_opp and split_part(l.job_number,'-',1) = o.quote_number::text and l.mover_id = m and l.kind not like 'sales%') then
      c := c || jsonb_build_object('stale', coalesce(c->'stale','{}'::jsonb) || jsonb_build_object(m::text, true));
    end if;
  elsif v_op in ('out','sales_out') then
    if exists (select 1 from pay_lines l, crm_opportunities o where o.id = v_opp and split_part(l.job_number,'-',1) = o.quote_number::text and l.mover_id = m
        and (l.kind like 'sales%') = (v_op = 'sales_out')) then raise exception 'Remove this person''s wages first.'; end if;
    if v_op = 'out' then c := c || jsonb_build_object('add', coalesce(c->'add','[]'::jsonb) - m::text, 'list', c->'list' - m::text, 'out', (coalesce(c->'out','[]'::jsonb) - m::text) || to_jsonb(m::text), 'stale', coalesce(c->'stale','{}'::jsonb) - m::text, 'roles', coalesce(c->'roles','{}'::jsonb) - m::text);
      if c->'list' = 'null'::jsonb then c := c - 'list'; end if;
    else c := c || jsonb_build_object('sales', coalesce(c->'sales','[]'::jsonb) - m::text, 'sales_out', (coalesce(c->'sales_out','[]'::jsonb) - m::text) || to_jsonb(m::text)); end if;
  elsif v_op = 'sales_add' then
    if exists (select 1 from crm_acct_sales_people(v_opp) z where z.mover_id = m) then raise exception 'This person is already on this job.'; end if;
    c := c || jsonb_build_object('sales', coalesce(c->'sales','[]'::jsonb) || to_jsonb(m::text), 'sales_out', coalesce(c->'sales_out','[]'::jsonb) - m::text);
  else raise exception 'Unknown payroll action'; end if;
  -- tips are split between the crew: one person more or less makes the calculated wages of the others wrong
  update crm_job_acct set crew = c, updated_at = now(), updated_by = by_name,
    charges_at = case when v_op in ('add','out') and v_had and (exists (select 1 from pay_lines l, crm_opportunities o where o.id = v_opp
      and split_part(l.job_number,'-',1) = o.quote_number::text and l.kind = 'tip' and l.source in ('crm','crm_auto'))) then now() else charges_at end
  where opp_id = v_opp;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function crm_acct_role_key(text), crm_acct_rate(uuid,text), crm_acct_pay_crew(uuid), crm_acct_crew_fix(), crm_acct_gen_wages_v2(uuid,boolean,text,uuid), crm_acct_sales_base(uuid),
  crm_acct_sales_people(uuid), crm_acct_gen_sales(uuid,boolean,text,uuid), crm_acct_mark_sales(text), crm_acct_unmark(text), crm_acct_attach_wages(uuid), crm_acct_payx(uuid), crm_acct_payroll(uuid,jsonb,text) from public, anon, authenticated;

do $do$
declare d text; r text[]; k int;
  reps text[][] := array[
   [$a$'crew', case when is_admin then coalesce((select jsonb_agg(to_jsonb(c)) from crm_acct_job_crew(v_id) c), '[]'::jsonb) end,$a$,
    $a$'crew', case when is_admin then coalesce((select jsonb_agg(to_jsonb(c)) from crm_acct_pay_crew(v_id) c), '[]'::jsonb) end,
      'payx', case when is_admin then crm_acct_payx(v_id) end,$a$],
   [$a$from crm_acct_job_crew(j.id) c), '[]'::jsonb))$a$, $a$from crm_acct_pay_crew(j.id) c), '[]'::jsonb))$a$],
   [$a$        update crm_job_acct set wages_at = now() where opp_id = v_id;
      end if;$a$,
    $a$        update crm_job_acct set wages_at = now() where opp_id = v_id;
      end if;
      perform crm_acct_gen_sales(v_id, true, me.name, null::uuid);$a$],
   [$a$      returning id into v_id;
    else
      update pay_periods$a$, $a$      returning id into v_id;
      perform crm_acct_attach_wages(v_id);
    else
      update pay_periods$a$],
   [$a$    perform crm_acct_mark_wages(v_job);$a$, $a$    if p->>'kind' like 'sales%' then perform crm_acct_mark_sales(v_job); else perform crm_acct_mark_wages(v_job); end if;$a$],
   [$a$    delete from pay_lines where id = v_id;$a$, $a$    select l.job_number into v_job from pay_lines l where l.id = v_id;
    delete from pay_lines where id = v_id;
    perform crm_acct_unmark(v_job);$a$],
   [$a$    v_n := crm_acct_gen_wages(v_id, coalesce((p->>'replace')::boolean,false), me.name);$a$,
    $a$    if exists (select 1 from crm_opportunities o join pay_lines l on split_part(l.job_number,'-',1) = o.quote_number::text and l.source = 'crm_auto' and l.kind not like 'sales%'
        join pay_periods pp on pp.id = l.period_id and pp.status = 'closed' where o.id = v_id) then
      raise exception 'The wages of this job are in a closed pay period. Reopen the pay period first.';
    end if;
    v_n := crm_acct_gen_wages_v2(v_id, coalesce((p->>'replace')::boolean,false), me.name, nullif(p->>'mover_id','')::uuid);$a$],
   [$a$    update crm_job_acct set wages_at = now() where opp_id = v_id;
    return jsonb_build_object('added', v_n);$a$,
    $a$    -- only a recalculation of the whole crew brings the job up to date
    update crm_job_acct set wages_at = now() where opp_id = v_id and (wages_at is null or (coalesce((p->>'replace')::boolean,false) and nullif(p->>'mover_id','') is null));
    return jsonb_build_object('added', v_n);

  elsif action = 'wage_crew' then
    return crm_acct_payroll(v_id, p, me.name);$a$]];
begin
  d := replace(pg_get_functiondef('public.crm_acct(text,jsonb)'::regprocedure), chr(13), '');
  for k in 1..array_length(reps,1) loop
    if (length(d) - length(replace(d, reps[k][1], ''))) / length(reps[k][1]) <> 1 then raise exception 'crm_acct: part % is not there exactly once', k; end if;
    d := replace(d, reps[k][1], reps[k][2]);
  end loop;
  execute d;
  -- the crew bar looks only at crew wages
  d := replace(pg_get_functiondef('public.crm_acct_base(uuid,date,date)'::regprocedure), chr(13), '');
  if (length(d) - length(replace(d, 'select sum(l.amount) amt from pay_lines l', ''))) / length('select sum(l.amount) amt from pay_lines l') <> 1
    or (length(d) - length(replace(d, 'pl.amt pay_amt,', ''))) / length('pl.amt pay_amt,') <> 1
    or (length(d) - length(replace(d, '(b.a_wat is not null and coalesce(b.pay_amt,0) <> 0 and', ''))) / length('(b.a_wat is not null and coalesce(b.pay_amt,0) <> 0 and') <> 1 then raise exception 'crm_acct_base changed'; end if;
  d := replace(d, 'select sum(l.amount) amt from pay_lines l', 'select sum(l.amount) amt, sum(l.amount) filter (where l.kind not like ''sales%'') camt from pay_lines l');
  d := replace(d, 'pl.amt pay_amt,', 'pl.amt pay_amt, pl.camt crew_amt,');
  d := replace(d, '(b.a_wat is not null and coalesce(b.pay_amt,0) <> 0 and', '(b.a_wat is not null and coalesce(b.crew_amt,0) <> 0 and');
  execute d;
end $do$;
