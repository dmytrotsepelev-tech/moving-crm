-- Estimate Accuracy Summary: "Jobs in Range (%)" and "Jobs Left Out", as in Smart Moving's report.
-- A job is in range when the final bill is inside the price range shown for its estimate (Settings, Price Ranges;
-- without a matching row: 5% under to 10% over, rounded to $50). Jobs without an estimate or a bill are left out.
create or replace function public.ins_in_range(est numeric, billed numeric) returns boolean language sql stable set search_path to 'public' as $f$
  select case when coalesce(est,0) <= 0 or billed is null then null else (
    select billed between coalesce(r.lo, floor(est*0.95/50)*50) and coalesce(r.hi, ceil(est*1.1/50)*50)
      from (select 1) one left join lateral (
        select (x->>'lowValue')::numeric lo, (x->>'highValue')::numeric hi
          from crm_settings s, jsonb_array_elements(case when jsonb_typeof(s.value->'price_ranges')='array' then s.value->'price_ranges' else '[]'::jsonb end) x
         where s.key='sm_est' and (x->>'value')::numeric >= est order by (x->>'value')::numeric limit 1) r on true) end
$f$;
revoke all on function public.ins_in_range(numeric,numeric) from public, anon, authenticated;
do $m$
declare d text; n text;
begin
  select replace(pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure), chr(13), '') into d;
  if d like '%Jobs in Range%' then return; end if;
  n := replace(d, '''Total Time Over/Under (%)'',round(sum(coalesce(act_hours,0)-coalesce(est_hours,0))*100/nullif(sum(est_hours),0),2)) x',
    '''Total Time Over/Under (%)'',round(sum(coalesce(act_hours,0)-coalesce(est_hours,0))*100/nullif(sum(est_hours),0),2),
        ''Jobs in Range (%)'',round(100.0*count(*) filter (where ins_in_range(est_total,invoiced))/nullif(count(*) filter (where ins_in_range(est_total,invoiced) is not null),0),2),
        ''Jobs Left Out'',count(*) filter (where ins_in_range(est_total,invoiced) is null)) x');
  if n = d then raise exception 'anchor not found'; end if;
  execute n;
end $m$;
