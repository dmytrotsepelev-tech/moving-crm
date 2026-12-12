-- Smart Insights: build the filter lists in one pass and refresh them every 30 minutes
-- (lists rarely change; the 10-minute run added load while the database was busy).
create or replace function public.ins_meta_build() returns jsonb
language sql stable security definer set search_path = public, extensions as $f$
  with t as (select (now() at time zone 'America/Los_Angeles')::date today),
  o as materialized (select rep, source, estimator, branch, service_type, received from ins_opp)
  select jsonb_build_object(
      'reps',(select jsonb_agg(distinct rep order by rep) from o, t where rep<>'(unassigned)' and received > t.today-800),
      'sources',(select jsonb_agg(distinct source order by source) from o, t where received > t.today-800),
      'exports',(select jsonb_object_agg(regexp_replace(lower(report),'[^a-z0-9]','','g'), jsonb_build_object('rows',n,'files',fl,'period',pr))
                   from (select report, sum(rows_n) n, count(*) fl, string_agg(coalesce(period,'all'),', ' order by period) pr from sm_report_files where report not like 'settings:%' group by report) x),
      'jobs_refreshed',(select max(loaded_at) from sm_all_jobs_report),
      'estimators',(select jsonb_agg(distinct estimator order by estimator) from o, t where estimator is not null and received > t.today-800),
      'branches',(select jsonb_agg(distinct branch order by branch) from o where branch is not null),
      'service_types',(select jsonb_agg(distinct service_type order by service_type) from o where service_type is not null),
      'affiliates',(select jsonb_agg(distinct data->>'affiliateName' order by data->>'affiliateName') from sm_opportunities where coalesce(data->>'affiliateName','')<>''),
      'tags',coalesce((select jsonb_agg(distinct tg order by tg) from crm_opportunities c, jsonb_array_elements_text(case when jsonb_typeof(c.extra->'tags')='array' then c.extra->'tags' else '[]'::jsonb end) tg),'[]'::jsonb)
        || '["Piano Move","Repeat Customer","VIP"]'::jsonb)
$f$;
revoke all on function public.ins_meta_build() from public, anon, authenticated;

select cron.schedule('insights-meta-refresh', '7,37 * * * *', 'select public.ins_meta_refresh()');

do $mig$
declare s text;
begin
  s := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  if position('at > now() - interval ''30 minutes''' in s) = 0 then return; end if;
  s := replace(s, 'at > now() - interval ''30 minutes''', 'at > now() - interval ''90 minutes''');
  execute s;
end $mig$;
