-- Test jobs stay out of the real numbers (Dec 29, 2026).
-- crm_private.v_real_jobs is crm_opportunities without test jobs: marked extra.test, or "test"/"testing" as a word in the name.
-- The reports below read it instead of the table. One job at a time functions, Accounting and Dispatch still see test jobs.
-- Whoever writes one of these functions again: read crm_private.v_real_jobs, not crm_opportunities.
create or replace view crm_private.v_real_jobs as
  select * from public.crm_opportunities
   where coalesce(extra->>'test','') <> 'true' and coalesce(customer_name,'') !~* '\mtest(ing)?\M';
revoke all on crm_private.v_real_jobs from public, anon, authenticated;

do $mig$
declare f record; d text; n text; r jsonb; bad text;
begin
  for f in select p.oid, p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
      ('crm_briefing_data','crm_needs_attention','crm_pacing','crm_demand','crm_sales_goal_actuals','crm_sales_dash_rep','crm_sales_rankings','crm_territory','crm_audience') loop
    d := pg_get_functiondef(f.oid);
    n := regexp_replace(d, '\m(from|join)(\s+)(public\.)?crm_opportunities\M', '\1\2crm_private.v_real_jobs', 'gi');
    if n = d then raise exception '% does not read crm_opportunities', f.proname; end if;
    execute n;
  end loop;
  -- the list of customers who did not confirm comes from a function Dispatch needs too
  d := pg_get_functiondef('public.crm_needs_attention(jsonb)'::regprocedure);
  n := replace(d, 'from crm_confirm_rows(today, today+1) r where ', 'from crm_confirm_rows(today, today+1) r where exists (select 1 from crm_private.v_real_jobs j where j.id=r.id) and ');
  if n = d then raise exception 'crm_needs_attention was not changed'; end if;
  execute n;
  -- own reports hand the whole job to crm_report_dim, so they keep the table and get a condition
  select pg_get_functiondef(p.oid) into d from pg_proc p where p.pronamespace='public'::regnamespace and p.proname='crm_reports_own';
  n := replace(d, 'between f1 and f2 and o.status<>''bad_lead''', 'between f1 and f2 and o.status<>''bad_lead'' and o.id in (select id from crm_private.v_real_jobs)');
  if n = d then raise exception 'crm_reports_own was not changed'; end if;
  execute n;
  -- similar jobs: the open job may be a test, the ones it is compared with may not
  select pg_get_functiondef(p.oid) into d from pg_proc p where p.pronamespace='public'::regnamespace and p.proname='crm_similar';
  n := replace(d, 'from crm_opportunities x where x.id<>o.id', 'from crm_private.v_real_jobs x where x.id<>o.id');
  if n = d then raise exception 'crm_similar was not changed'; end if;
  execute n;

  -- every report has to run, or nothing is changed (goals and the dashboard of one salesperson need a signed-in user, so not here)
  r := crm_briefing_data();
  select string_agg(e->>'q', ',') into bad from jsonb_each(r) z(k,v), jsonb_array_elements(case when jsonb_typeof(v)='array' then v else '[]' end) e
   where exists (select 1 from crm_opportunities o where o.quote_number::text = e->>'q' and o.extra->>'test'='true');
  if bad is not null then raise exception 'test jobs still in the briefing: %', bad; end if;
  perform crm_needs_attention('{}'); perform crm_pacing('{}'); perform crm_demand('{}');
  perform crm_reports_own('{"action":"run","spec":{"basis":"booked","from":"2026-12-01","to":"2026-12-31"}}');
  perform crm_sales_rankings('{}');
  perform crm_territory('{"from":"2026-10-01","to":"2026-12-31"}'); perform crm_audience('{}');
end $mig$;
