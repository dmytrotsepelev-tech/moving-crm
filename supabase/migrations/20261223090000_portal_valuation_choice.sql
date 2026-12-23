-- Customer Service thread (Dec 22, 2026, Daniel asked): the customer can pick the paid valuation option
-- on the estimate page before signing; its price is added to the estimate charges.
create or replace function public.crm_portal_valuation(token uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r crm_opportunities; nm text := btrim(coalesce(p->>'name','')); opt text[]; line text; cost numeric := 0; txt text := '';
  est jsonb; calc jsonb; old numeric := 0; delta numeric; found_opt boolean := false; ch jsonb; ln jsonb;
begin
  select * into r from crm_opportunities where portal_token = token;
  if not found then raise exception 'This estimate link is not available. Please contact us.'; end if;
  if r.signed_at is not null then raise exception 'This estimate is already signed. Please call us to change the valuation.'; end if;
  foreach line in array string_to_array((select value#>>'{}' from crm_settings where key='valuation'), E'\n') loop
    opt := string_to_array(line, '|');
    if btrim(opt[1]) = nm then found_opt := true; cost := coalesce(nullif(regexp_replace(coalesce(opt[2],''),'[^0-9.]','','g'),'')::numeric,0); txt := btrim(coalesce(opt[3],'')); end if;
  end loop;
  if not found_opt then raise exception 'That valuation option is not available.'; end if;
  est := coalesce(r.estimate,'{}'::jsonb); calc := coalesce(est->'calc','{}'::jsonb);
  -- what the valuation costs on the estimate now (a line we added before, or any Valuation charge line)
  select coalesce(sum((x->>'amount')::numeric),0) into old from jsonb_array_elements(coalesce(calc->'lines','[]')) x
   where x->>'id'='cval' or x->>'cat'='Valuation' or x->>'k'='val';
  ch := coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(est->'charges','[]')) x where not (x->>'id'='cval' or x->>'cat'='Valuation')),'[]');
  ln := coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(calc->'lines','[]')) x where not (x->>'id'='cval' or x->>'cat'='Valuation' or x->>'k'='val')),'[]');
  if cost > 0 then
    ch := ch || jsonb_build_array(jsonb_build_object('id','cval','cat','Valuation','name',nm,'type','Valuation','by_customer',true,
            'q',jsonb_build_object('price',cost,'declared',25000,'ded',500,'note','Chosen by the customer on the estimate page')));
    ln := ln || jsonb_build_array(jsonb_build_object('k','ch','id','cval','cat','Valuation','label',nm,'amount',cost,'detail','Chosen by the customer on the estimate page','disc',0,'ov',false));
  end if;
  delta := cost - old;
  calc := calc || jsonb_build_object('lines',ln,'valuation',nm,'valuationText',txt,
            'subtotal',coalesce((calc->>'subtotal')::numeric,0)+delta,'total',coalesce((calc->>'total')::numeric,0)+delta);
  est := est || jsonb_build_object('charges',ch,'valuation',nm,'calc',calc);
  update crm_opportunities set estimate=est, est_total=coalesce(est_total,0)+delta where id=r.id returning * into r;
  insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status',
    'Customer chose valuation on the estimate page: '||nm||case when delta<>0 then ' ('||case when delta>0 then '+' else '-' end||'$'||to_char(abs(delta),'FM999,990.00')||' on the estimate)' else '' end,'Customer');
  return public.crm_portal_payload(r) || jsonb_build_object('can_reserve', exists(select 1 from sm_private_settings where name='STRIPE_SECRET_KEY'), 'paid', coalesce(r.payments_total,0) > 0, 'stripe_pk', (select value#>>'{}' from crm_settings where key='stripe_pk'), 'deposit', coalesce(nullif((r.estimate#>>'{calc,deposit}')::numeric,0),300),
    'pay_terms', null);
end $$;
grant execute on function public.crm_portal_valuation(uuid,jsonb) to anon, authenticated;

-- claim page: say when the job had the paid valuation, so the payout calculator uses it
do $$ declare d text; begin
  d := pg_get_functiondef('public.crm_claim_photos(jsonb)'::regprocedure);
  d := replace(d, $q$'move_date', o.service_date,$q$, $q$'move_date', o.service_date, 'valuation', o.estimate->>'valuation', 'val_price', (select sum((x->>'amount')::numeric) from jsonb_array_elements(coalesce(o.estimate->'calc'->'lines','[]')) x where x->>'cat'='Valuation' or x->>'k'='val'),$q$);
  if position('val_price' in d)=0 then raise exception 'not replaced'; end if;
  execute d;
end $$;
