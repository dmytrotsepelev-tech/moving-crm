-- Dec 29, 2026 (Daniel: "Can you add 3% to charges"): when the card fee is already a line in the job's final charges,
-- no way of paying by card adds it again. Removing the line brings the normal rule back by itself.
create or replace function public.crm_fee_pct_for(p_opp uuid) returns numeric language sql stable security definer set search_path to 'public' as $f$
  select case when exists (
      select 1 from crm_job_acct a, jsonb_array_elements(case when jsonb_typeof(a.final->'lines')='array' then a.final->'lines' else '[]'::jsonb end) l
       where a.opp_id = p_opp and l->>'name' ~* '(credit )?card (processing )?fee' and coalesce(nullif(l->>'amount','')::numeric,0) > 0)
    then 0 else public.crm_fee_pct() end $f$;
revoke all on function public.crm_fee_pct_for(uuid) from public, anon, authenticated;
grant execute on function public.crm_fee_pct_for(uuid) to service_role;

do $m$
declare s text; e record; n int;
begin
  for e in select * from (values
    -- function, expected count, old, new (in order)
    ('crm_portal_pay',1,$a$    ||'&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint||'&line_items[1][price_data][product_data][name]='||urlencode('Card fee ('||trim_scale(crm_fee_pct())||'%)')$a$,
      $b$    ||case when fee>0 then '&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint||'&line_items[1][price_data][product_data][name]='||urlencode('Card fee ('||trim_scale(crm_fee_pct_for(o.id))||'%)') else '' end$b$),
    ('crm_portal_pay',1,$a$case when tip>0 then '&line_items[2][quantity]=1&line_items[2][price_data][currency]=usd&line_items[2][price_data][unit_amount]='||round(tip*100)::bigint||'&line_items[2][price_data]$a$,
      $b$case when tip>0 then replace('&line_items[2][quantity]=1&line_items[2][price_data][currency]=usd&line_items[2][price_data][unit_amount]=','[2]',case when fee>0 then '[2]' else '[1]' end)||round(tip*100)::bigint||case when fee>0 then '&line_items[2]' else '&line_items[1]' end||'[price_data]$b$),
    ('crm_portal_pay',1,$a$' (incl. '||trim_scale(crm_fee_pct())||'% card fee'||case when tip>0 then ' and a $'||to_char(tip,'FM999,990.00')||' crew tip' else '' end||')'$a$,
      $b$case when fee>0 then ' (incl. '||trim_scale(crm_fee_pct_for(o.id))||'% card fee' else ' (the card fee is already in the charges' end||case when tip>0 then ', with a $'||to_char(tip,'FM999,990.00')||' crew tip' else '' end||')'$b$),
    ('crm_portal_pay',3,'crm_fee_pct()','crm_fee_pct_for(o.id)'),
    ('crm_pay',1,'crm_fee_pct()','crm_fee_pct_for(o.id)'),
    ('crm_stripe_charge',1,'crm_fee_pct()','crm_fee_pct_for(r.id)'),
    ('crm_stripe_charge_embed',1,'crm_fee_pct()','crm_fee_pct_for(r.id)'),
    ('crm_crew',1,$a$crm_crew_job(o,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct()))$a$,$b$crm_crew_job(o,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct_for(o.id)))$b$),
    ('crm_crew',1,$a$' plus the '||trim_scale(crm_fee_pct())||'% card fee): '$a$,$b$case when crm_fee_pct_for(r.id)>0 then ' plus the '||trim_scale(crm_fee_pct())||'% card fee' else ', card fee included' end||'): '$b$),
    ('crm_crew',1,$a$' + '||trim_scale(crm_fee_pct())||'% fee ('$a$,$b$case when crm_fee_pct_for(r.id)>0 then ' + '||trim_scale(crm_fee_pct())||'% fee (' else ', card fee already in the charges (' end$b$),
    ('crm_crew',8,$a$jsonb_build_object('fee_pct',trim_scale(crm_fee_pct()))$a$,$b$jsonb_build_object('fee_pct',trim_scale(crm_fee_pct_for(r.id)))$b$),
    ('crm_crew',1,$a$'fee_pct',crm_fee_pct(),'tip_option'$a$,$b$'fee_pct',crm_fee_pct_for(r.id),'tip_option'$b$),
    ('crm_crew',1,$a$round(amt*crm_fee_pct()/100,2)$a$,$b$round(amt*crm_fee_pct_for(r.id)/100,2)$b$)
  ) v(f,c,a,b) loop
    if (select count(*) from pg_proc where proname=e.f and pronamespace='public'::regnamespace) <> 1 then raise exception '% is not one function', e.f; end if;
    select replace(pg_get_functiondef(oid),chr(13),'') into s from pg_proc where proname=e.f and pronamespace='public'::regnamespace;
    n := (length(s)-length(replace(s,e.a,'')))/length(e.a);
    if n <> e.c then raise exception '%: expected % of "%", found %', e.f, e.c, left(e.a,60), n; end if;
    execute replace(s,e.a,e.b);
  end loop;
end $m$;
