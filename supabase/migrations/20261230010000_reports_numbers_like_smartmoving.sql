-- Reports: numbers and filters like SmartMoving. Changes only the function crm_insights, no data.
-- Lead Status and Bad Leads details; Sales Commission and Job Revenue count closed jobs only; profit uses all expenses; invoice sent date;
-- payments and refunds taken in SmartMoving after the copy; payroll columns; storage line names; all 91 columns of All Jobs; Payments and Refunds filters.
-- Stops without changing anything if the function is not the version this was tested on.
do $do$
declare d text := replace(pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure), chr(13), ''); r text[]; i int;
begin
  if md5(d) = 'bf38648a4bab33e2d1c4c31eb3d5fb21' then return; end if;
  if md5(d) <> 'e50ab36e3ea5191509ef34f4af856f7f' then raise exception 'crm_insights has changed, make this file again'; end if;
  r := array[
$a$geles')::date,'Sales$a$,
$b$geles'),'Sales$b$,
$a$->>'Provider'=f_src)$a$,
$b$->>'Provider'=f_src) and ins_fmatch(e.data->>'Provider', p->'f'->'ReferralSource')$b$,
$a$received > coalesce((select max(ins_date(e2.data->>'Date Lead Received')) from ins_export('Bad Leads') e2), date '1990-01-01'$a$,
$b$(bad_date >= date '2026-12-08' or received > coalesce((select max(ins_date(e2.data->>'Date Lead Received')) from ins_export('Bad Leads') e2), date '1990-01-01')$b$,
$a$round(coalesce(o.est_total,0)*coalesce(nullif(p->>'rate','')::numeric,4)/100,2) comm from _o o where o.status in ('completed','closed')$a$,
$b$coalesce(sc.cm, pl.cm, round(coalesce(o.est_total,0)*coalesce(nullif(p->>'rate','')::numeric,4)/100,2)) comm
      from _o o
      left join (select split_part(e.data->>'Job Number','-',1) qn, sum(ins_num(e.data->>'Commissions')) cm from ins_export('Sales Commission Details') e group by 1) sc on sc.qn=o.q::text
      left join (select split_part(l.job_number,'-',1) qn, sum(l.amount) cm from pay_lines l where l.kind='sales_commission' group by 1) pl on pl.qn=o.q::text
      where o.status='closed'$b$,
$a$tus in ('completed','closed')),
$a$,
$b$tus='closed'),
$b$,
$a$coalesce(wages,0)-coalesce(a_ccfee,0),2),
      'Profit Percent',round((coalesce(invoiced,est_total)-coalesce(wages,0)-coalesce(a_ccfee,0))*100/nullif(coalesce(invoiced,est_total),0),2),
      'Sales Person',rep,'Estimator',estimator,'Referral Source',source,'_expense',coalesce(wages,0)+coalesce(a_ccfee,0)) order by service_date, q) into res
    from _o$a$,
$b$xp.x,2),
      'Profit Percent',round((coalesce(invoiced,est_total)-xp.x)*100/nullif(coalesce(invoiced,est_total),0),2),
      'Sales Person',rep,'Estimator',estimator,'Referral Source',source,'_expense',xp.x) order by service_date desc, q desc) into res
    from _o cross join lateral (select greatest(coalesce(wages,0)+coalesce(a_ccfee,0), coalesce((select ins_num(pe.totals->>'expenses') from sm_profit_exp pe where pe.quote_number=_o.q order by pe.synced_at desc limit 1),0)) x) xp
   $b$,
$a$ At',completed_date,$a$,
$b$ At',coalesce((select max(ci.sent_at at time zone 'America/Los_Angeles')::date from crm_invoices ci where ci.opp_id=_o.id),
        (select max(ins_date(split_part(ob.data->>'Invoice Sent At',' ',1))) from ins_export('Outstanding Balances') ob where ins_num(ob.data->>'Quote #')=_o.q and coalesce(ob.data->>'Invoice Sent At','')<>'')),$b$,
$a$oalesce(initcap(c.method),'Other'), coalesce(initcap(c.kind),'Payment'),
        c.paid_at, null, 'CRM', false, null, null, null, null, null, c.note, null
      from crm_payments c join crm_opportunities o on o.id=c.opp_id where not coalesce(c.voided,false$a$,
$b$ase when c.method ilike 'credit card%' then 'Credit Card' else coalesce(initcap(c.method),'Other') end,
        case when c.kind='final' then 'Balance due' else coalesce(initcap(c.kind),'Payment') end,
        c.paid_at, null, 'CRM', false, null, substring(c.method from '([0-9]{4})\s*$'), null, null, null, c.note, null
      from crm_payments c join crm_opportunities o on o.id=c.opp_id where not coalesce(c.voided,false)
      union all  -- taken in Smart Moving after the copy of its Payments report; one also written down in the CRM is counted once
      select o.id, o.quote_number, o.customer_name, 'San Diego', (y.v->>'amount')::numeric, 0, case when y.v->>'debit'='true' then 'Debit Card' else coalesce(y.v->>'method','Other') end,
        case y.v->>'cat' when 'BalanceDue' then 'Balance due' else y.v->>'cat' end, y.d, null, 'Smart Moving', false, ins_num(y.v->>'fee'), y.v->>'last4', null, null, null, null, null
      from sm_opp_extra ex join crm_opportunities o on o.quote_number=ex.quote_number
      cross join lateral (select v, ((v->>'at')::timestamptz at time zone 'America/Los_Angeles')::date d from jsonb_array_elements(case when jsonb_typeof(ex.payments)='array' then ex.payments else '[]'::jsonb end) v) y
      where rpt<>'refunds' and coalesce(y.v->>'voided','false')<>'true' and y.d > (select max(ins_date(e3.data->>'Date')) from ins_export('Payments') e3)
        and not exists (select 1 from crm_payments c2 where c2.opp_id=o.id and not coalesce(c2.voided,false) and c2.amount=(y.v->>'amount')::numeric and abs(c2.paid_at-y.d)<=10$b$,
$a$') between d1 and d2;$a$,
$b$') between d1 and d2;
      select coalesce(jsonb_agg(z.r order by z.d desc),'[]'::jsonb) || coalesce(res,'[]'::jsonb) into res from (
        select y.d, jsonb_build_object('_id',o.id,'Quote/Account #','Quote '||o.quote_number,'Customer Name',o.customer_name,'Branch','San Diego','Payment Type',case when y.v->>'debit'='true' then 'Debit Card' else y.v->>'method' end,
          'Refund',(y.v->>'amount')::numeric,'CC #',y.v->>'last4','Refund Date',y.d) r
        from sm_opp_extra ex join crm_opportunities o on o.quote_number=ex.quote_number
        cross join lateral (select v, ((v->>'at')::timestamptz at time zone 'America/Los_Angeles')::date d from jsonb_array_elements(case when jsonb_typeof(ex.payments)='array' then ex.payments else '[]'::jsonb end) v) y
        where (y.v->>'amount')::numeric<0 and coalesce(y.v->>'voided','false')<>'true' and y.d between d1 and d2 and y.d > (select max(ins_date(e3.data->>'Refund Date')) from ins_export('Refunds') e3)
          and not exists (select 1 from crm_payments c2 where c2.opp_id=o.id and not coalesce(c2.voided,false) and c2.amount=(y.v->>'amount')::numeric and abs(c2.paid_at-y.d)<=10)
        union all
        select c.paid_at, jsonb_build_object('_id',o.id,'Quote/Account #','Quote '||o.quote_number,'Customer Name',o.customer_name,'Branch','San Diego','Payment Type',case when c.method ilike 'credit card%' then 'Credit Card' else initcap(c.method) end,
          'Refund',c.amount,'CC #',substring(c.method from '([0-9]{4})\s*$'),'Refund Date',c.paid_at,'Refund Reason',c.note)
        from crm_payments c join crm_opportunities o on o.id=c.opp_id where c.amount<0 and not coalesce(c.voided,false) and c.paid_at between d1 and d2) z;$b$,
$a$ '%comm%' then amoun$a$,
$b$ '%comm%' and coalesce(description,'') !~ '^(Labor|Materials|Fuel):' then amount end,
        'Labor Commission',case when kind ilike '%comm%' and description ~ '^Labor:' then amount end,'Materials Commission',case when kind ilike '%comm%' and description ~ '^Materials:' then amount end,
        'Fuel Surcharge Fees Commission',case when kind ilike '%comm%' and description ~ '^Fuel:' then amoun$b$,
$a$kind ilike '%lump%' or kind ilike '%bonus%' or kind ilike '%other%$a$,
$b$hours is null and amount>0 and kind !~* '(comm|tip|deduct|hour|wage)$b$,
$a$l',amount) order by $a$,
$b$l',amount)
        || '{"Moving Labor Commission":null,"Packing Labor Commission":null,"Transportation Commission":null,"Services Commission":null,"Valuation Commission":null,"Truck Fees Commission":null,"Trip Fees Commission":null,"Travel Time Fees Commission":null,"Prepaid Storage Commission":null,"Warehouse Handling Commission":null,"Bulky Item Commission":null,"Shuttle Fee Commission":null,"Trip & Travel Fee Commission":null,"Storage in Transit Commission":null,"Insurance Commission":null,"Other Fees Commission":null}'::jsonb order by $b$,
$a$coalesce(l->>'item',initcap(l->>'kind'),'Other'),'Amount',round(sum((l->>'amount')::numeric),2)) x
        from crm_storage_invoices i, jsonb_array_elements(coalesce(i.lines,'[]'::jsonb)) l
        where i.invoiced between d1 and d2 and coalesce(i.status,'') not ilike 'void%' group by coalesce(l->>'item',initcap(l->>'kind'),'Other')$a$,
$b$g.cat,'Amount',round(sum(g.amt),2)) x from (
          select case when lower(l->>'item')='monthly storage' then case when sa.storage_type ilike 'perm%' then 'Monthly Perm' else 'Monthly SIT' end else coalesce(l->>'item',initcap(l->>'kind'),'Other') end cat, (l->>'amount')::numeric amt
          from crm_storage_invoices i left join crm_storage_accounts sa on sa.id=i.account_id cross join lateral jsonb_array_elements(coalesce(i.lines,'[]'::jsonb)) l
          where i.invoiced between d1 and d2 and coalesce(i.status,'') not ilike 'void%') g group by g.cat$b$,
$a$)
        when 'move$a$,
$b$)
          || coalesce((select jsonb_object_agg(lb, to_jsonb(ajr)->regexp_replace(lower(lb),'[^a-z0-9]+','_','g')) from sm_all_jobs_report ajr
            cross join lateral (select jsonb_array_elements_text(to_jsonb(rf.columns)) lb from sm_report_files rf where rf.id=(select max(id) from sm_report_files where report='all-jobs')) ls
            where ajr.job_id=j.job_id and lb not in ('Job Number','Opportunity Status','Job Date','Customer Name','Opportunity Type','Job Type','Referral Source','Volume','Weight','Round Trip Mileage','Hourly Rate Billed',
              'Total Estimated Cost','Total Actual Cost','Tip Amount','Wages','Crew Member Names','Truck Names','Job Rating','Sales Person Name','Total Estimated Time Hours','Actual Time Hours')),'{}'::jsonb)
        when 'move$b$,
$a$tatus',j.opportunity_status,'Job D$a$,
$b$tatus',coalesce(o.status_label,j.opportunity_status),'Job D$b$,
$a$ject('Job Date',o.se$a$,
$b$ject('Job Number',coalesce(o.job_numbers,o.q||'-1'),'Opportunity Status',o.status_label,'Job Date',o.service_date,'Customer Name',o.customer,'Sales Person',o.rep,'Opportunity Type',o.opp_type,
          'Job Type',o.service_type,'Referral Source',o.source,'Volume',o.volume,'Weight',o.weight,'Estimated Hours',o.est_hours,'Total Estimated Cost',o.est_total,'Total Actual Cost',o.invoiced,
          'Crew Member Names',o.crew,'Truck Names',o.trucks,'_id',o.id,'_d',o.service_date,'_n',o.q::text)
      from ins_opp o where rpt='all_jobs' and o.service_date between d1 and d2 and (f_rep is null or o.rep=f_rep) and o.status<>'bad_lead' and (o.q < 900000 or coalesce(o.customer,'') !~* '\mtest\M')
        and (o.status in ('booked','completed','closed','cancelled') or o.est_total>0) and not exists (select 1 from ins_jobs j where j.quote_number=o.q)
      union all
      select jsonb_build_object('Job Date',o.se$b$,
$a$  return jsonb_build_object('r$a$,
$b$  if rpt in ('comm_det','comm_sum') then
    return jsonb_build_object('rows', coalesce(res,'[]'::jsonb), 'unclosed', (select count(*) from _o where status='completed'));
  end if;
  return jsonb_build_object('r$b$,
$a$id,'Quote/Account #',coalesce(q::text,sacct),'Customer Name',$a$,
$b$pp.id,'Quote/Account #',coalesce(pp.q::text,sacct),'Customer Name',pp.$b$,
$a$branch,'Custom Payment Description',descr,'Payment Category',cat,'_refund',case when amount<0 then -amount else 0 end) order by pdate desc, q) into res
      from _p where pdate between d1 and d2$a$,
$b$pp.branch,'Custom Payment Description',descr,'Payment Category',cat,'_refund',case when amount<0 then -amount else 0 end,
        'Sales Person',io.rep,'Estimator',io.estimator,'Referral Source',io.source,'Service Type',io.service_type) order by pdate desc, pp.q) into res
      from _p pp left join ins_opp io on io.id=pp.id where pdate between d1 and d2
       and ins_fmatch(io.rep, p->'f'->'SalesPerson') and ins_fmatch(io.estimator, p->'f'->'Estimator') and ins_fmatch(io.source, p->'f'->'ReferralSource')
       and ins_fmatch(io.service_type, p->'f'->'ServiceType') and ins_fmatch(pp.branch, p->'f'->'Branch')
       and ins_fmatch(case when ptype ~* '^credit card\s*\((?!record only)' then 'Credit Card' else ptype end, p->'f'->'PaymentType')
       and ins_fmatch(case when lower(cat)='final' then 'Balance due' else cat end, p->'f'->'PaymentCategory')$b$,
$a$'Refunded By',e.data$a$,
$b$'Sales Person',io.rep,'Estimator',io.estimator,'Referral Source',io.source,'Service Type',io.service_type,
        'Refunded By',e.data$b$,
$a$
      where ins_date(e.data->>'Refund Date') between d1 and d2$a$,
$b$ left join ins_opp io on io.id=o.id
      where ins_date(e.data->>'Refund Date') between d1 and d2
       and ins_fmatch(io.rep, p->'f'->'SalesPerson') and ins_fmatch(io.estimator, p->'f'->'Estimator') and ins_fmatch(io.source, p->'f'->'ReferralSource')
       and ins_fmatch(io.service_type, p->'f'->'ServiceType') and ins_fmatch(e.data->>'Branch', p->'f'->'Branch') and ins_fmatch(e.data->>'Payment Type', p->'f'->'PaymentType')$b$,
$a$o.sales_rep=f_rep)),$a$,
$b$o.sales_rep=f_rep)
                 and ins_fmatch(coalesce(nullif(o.source,''),'(none)'), p->'f'->'ReferralSource') and ins_fmatch(coalesce(nullif(trim(o.sales_rep),''),'(unassigned)'), p->'f'->'SalesPerson')),$b$];
  for i in 1..array_length(r,1)/2 loop d := replace(d, r[i*2-1], r[i*2]); end loop;
  if md5(d) <> 'bf38648a4bab33e2d1c4c31eb3d5fb21' then raise exception 'crm_insights: result differs'; end if;
  execute d;
end $do$;
