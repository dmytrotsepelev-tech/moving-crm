-- Report totals compared with SmartMoving's own exports. Changes only the function crm_insights, no data.
-- Commission: nothing for people SmartMoving paid nothing, a person's saved percentages, base = invoices that earned commission. Profit: SmartMoving's own costs.
-- Outstanding: lost and cancelled jobs with a bill. Unapplied storage payments: payments only, with the card type.
do $do$
declare d text := replace(pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure), chr(13), ''); r text[]; i int;
begin
  if md5(d) = 'e2066824992d774fa7f38334a7988d93' then return; end if;
  if md5(d) <> '8363a2a2a4cab1244b7df37746f92d19' then raise exception 'crm_insights has changed, make this file again'; end if;
  r := array[
$a$coalesce(sc.cm, pl.cm, round(coalesce(o.est_total,0)*coalesce(nullif(p->>'rate','')::numeric,4)/100,2)) comm$a$,
$b$coalesce(sc.cm, pl.cm, case when nz.rep is not null and o.service_date <= date '2026-12-09' then 0 end,
        round(coalesce(o.invoiced,o.est_total,0)*sv.pc/100,2), round(coalesce(o.est_total,0)*coalesce(nullif(p->>'rate','')::numeric,4)/100,2)) comm$b$,
$a$from pay_lines l where l.kind='sales_commission' group by 1) pl on pl.qn=o.q::text$a$,
$b$from pay_lines l where l.kind='sales_commission' group by 1) pl on pl.qn=o.q::text
      left join (select trim(c.sales_rep) rep from ins_export('Sales Commission Details') e join crm_opportunities c on c.quote_number::text=split_part(e.data->>'Job Number','-',1)
        group by 1 having sum(ins_num(e.data->>'Commissions'))=0) nz on nz.rep=o.rep  -- people Smart Moving paid no commission
      left join lateral (select ins_num(u.value->'commission'->>lower(coalesce(o.opp_type,'local'))) pc from crm_settings cs, jsonb_each(case when jsonb_typeof(cs.value)='object' then cs.value else '{}'::jsonb end) u
        where cs.key='smx:user-management' and jsonb_typeof(u.value)='object' and coalesce(u.value->>'movedTo','')='' and lower(trim(u.value->>'displayName'))=lower(o.rep)
          and ins_num(u.value->'commission'->>lower(coalesce(o.opp_type,'local')))>0 limit 1) sv on true$b$,
$a$'Commission Base',round(sum(est_total),2)$a$,
$b$'Commission Base',round(coalesce(sum(coalesce(invoiced,est_total)-coalesce(a_tax,0)-coalesce(a_tips,0)) filter (where comm<>0),0),2)$b$,
$a$from _o where status in ('completed','closed') and coalesce(invoiced,est_total)-paid > 0.01;$a$,
$b$from _o where (status in ('completed','closed') or (status in ('lost','cancelled') and invoiced is not null)) and coalesce(invoiced,est_total)-paid > 0.01;$b$,
$a$'Type',initcap(coalesce(p.kind,'Payment')),
      'Payment Amount'$a$,
$b$'Type',coalesce(nullif(split_part(coalesce(p.description,''),' - ',1),''),'Payment'),
      'Payment Amount'$b$,
$a$where coalesce(p.unapplied,0)>0 and coalesce(p.status,'') not ilike 'void%';$a$,
$b$where coalesce(p.unapplied,0)>0 and coalesce(p.status,'') not ilike 'void%' and lower(coalesce(p.kind,'payment'))='payment';$b$,
$a$(select greatest(coalesce(wages,0)+coalesce(a_ccfee,0), coalesce((select ins_num(pe.totals->>'expenses') from sm_profit_exp pe where pe.quote_number=_o.q order by pe.synced_at desc limit 1),0)) x) xp$a$,
$b$(select coalesce(
        (select ins_num(pe.totals->>'expenses') + case when pe.expenses @> '[{"category":"Payroll"}]'::jsonb then 0 else coalesce(_o.wages,0) end  -- payroll was not in yet when it was copied
           from sm_profit_exp pe where pe.quote_number=_o.q and pe.totals->>'expenses' is not null order by pe.synced_at desc limit 1),
        (select ins_num(e.data->>'Revenue')-ins_num(e.data->>'Profit Amount') from ins_export('Profitability Details') e where ins_num(e.data->>'Quote #')=_o.q limit 1),
        coalesce(wages,0)+coalesce(a_ccfee,0)) x) xp$b$];
  for i in 1..array_length(r,1)/2 loop d := replace(d, r[i*2-1], r[i*2]); end loop;
  if md5(d) <> 'e2066824992d774fa7f38334a7988d93' then raise exception 'crm_insights: result differs'; end if;
  execute d;
end $do$;
