-- Dec 23, 2026 (Daniel): the credit card fee is 3% everywhere (was 5%).
-- One setting, crm_settings tariff.card_fee_pct, now drives the pay page, office charges, crew card links, texts and documents.
-- Charges are capped at that %, so a browser tab still open from before cannot add 5%. The internal cost estimate in profit_model (3.8%) is not the customer fee and stays.
begin;
create table if not exists __backup_card_fee_20261223 as
  select 'setting' as kind, key as id, value::text as body from crm_settings where key in ('tariff','storage','smx:customer-portal-types')
  union all select 'template', id, body from sm_doc_templates where body like '%adds a 5\% card fee%'
  union all select 'function', p.oid::regprocedure::text, pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='public' and p.proname in ('crm_portal_pay','crm_crew','crm_stripe_charge','crm_stripe_charge_embed','crm_pay');
alter table __backup_card_fee_20261223 enable row level security;
revoke all on __backup_card_fee_20261223 from anon, authenticated;

create or replace function public.crm_fee_pct() returns numeric language sql stable security definer set search_path to 'public' as $f$
  select coalesce((select nullif(value->>'card_fee_pct','')::numeric from crm_settings where key='tariff'),3) $f$;
revoke execute on function public.crm_fee_pct() from public, anon, authenticated;

-- patch the live functions in place; stops if any piece is not found exactly as often as expected
do $do$ declare x record; def text; begin
  for x in select v.f, array_agg(array[v.a,v.b,v.n::text] order by v.i) r from (values
    (1,'crm_portal_pay',$q$round(bal * 0.05, 2)$q$,$q$round(bal * crm_fee_pct()/100, 2)$q$,1),
    (2,'crm_portal_pay',$q$round((amt + tip) * 0.05, 2)$q$,$q$round((amt + tip) * crm_fee_pct()/100, 2)$q$,1),
    (3,'crm_portal_pay',$q$'fee', fee,$q$,$q$'fee', fee, 'fee_pct', trim_scale(crm_fee_pct()),$q$,1),
    (4,'crm_portal_pay',$q$'Card fee (5%)'$q$,$q$'Card fee ('||trim_scale(crm_fee_pct())||'%)'$q$,1),
    (5,'crm_portal_pay',$q$(incl. 5% card fee'$q$,$q$(incl. '||trim_scale(crm_fee_pct())||'% card fee'$q$,1),
    (6,'crm_crew',$q$plus the 5% card fee, texted$q$,$q$plus the card fee, texted$q$,1),
    (7,'crm_crew',$q$'fee_pct',5,'tip$q$,$q$'fee_pct',crm_fee_pct(),'tip$q$,1),
    (8,'crm_crew',$q$' plus the 5% card fee): '$q$,$q$' plus the '||trim_scale(crm_fee_pct())||'% card fee): '$q$,1),
    (9,'crm_crew',$q$round(amt*0.05,2)$q$,$q$round(amt*crm_fee_pct()/100,2)$q$,1),
    (10,'crm_crew',$q$' + 5% fee ('$q$,$q$' + '||trim_scale(crm_fee_pct())||'% fee ('$q$,1),
    (11,'crm_crew',$q$return crm_crew_job(r, a.name);$q$,$q$return crm_crew_job(r,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct()));$q$,7),
    (12,'crm_crew',$q$return crm_crew_job(r,a.name);$q$,$q$return crm_crew_job(r,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct()));$q$,1),
    (13,'crm_crew',$q$jsonb_agg(crm_crew_job(o,a.name) order$q$,$q$jsonb_agg(crm_crew_job(o,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct())) order$q$,1),
    (14,'crm_stripe_charge',$q$least(fee_pct,10)$q$,$q$least(fee_pct,crm_fee_pct())$q$,1),
    (15,'crm_stripe_charge_embed',$q$least(fee_pct,10)$q$,$q$least(fee_pct,crm_fee_pct())$q$,1),
    (16,'crm_pay',$q$least((p->>'fee_pct')::numeric,10)$q$,$q$least((p->>'fee_pct')::numeric,crm_fee_pct())$q$,1)
  ) v(i,f,a,b,n) group by v.f loop
    def := pg_get_functiondef(('public.'||x.f)::regproc);
    for k in 1..array_length(x.r,1) loop
      if (length(def)-length(replace(def,x.r[k][1],'')))/length(x.r[k][1]) <> x.r[k][3]::int then raise exception '% changed, not found as expected: %', x.f, x.r[k][1]; end if;
      def := replace(def,x.r[k][1],x.r[k][2]);
    end loop;
    execute def;
  end loop;
end $do$;

update crm_settings set value = value || '{"card_fee_pct":3}', updated_at=now() where key in ('tariff','storage');
update crm_settings set value = replace(value::text,'adds a 5% card fee','adds a 3% card fee')::jsonb, updated_at=now() where key='smx:customer-portal-types';
update sm_doc_templates set body = replace(body,'adds a 5% card fee','adds a 3% card fee') where body like '%adds a 5\% card fee%';
commit;
