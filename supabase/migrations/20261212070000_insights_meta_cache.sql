-- Smart Insights: filter lists (reps, sources, estimators...) are read from a small
-- cache refreshed every 10 minutes, so the Filters drawer opens at once.
create table if not exists public.ins_meta_cache(id int primary key default 1, at timestamptz not null default now(), v jsonb not null);
alter table public.ins_meta_cache enable row level security;

create or replace function public.ins_meta_build() returns jsonb
language sql stable security definer set search_path = public, extensions as $f$
  with t as (select (now() at time zone 'America/Los_Angeles')::date today)
  select jsonb_build_object(
      'reps',(select jsonb_agg(distinct rep order by rep) from ins_opp, t where rep<>'(unassigned)' and received > t.today-800),
      'sources',(select jsonb_agg(distinct source order by source) from ins_opp, t where received > t.today-800),
      'exports',(select jsonb_object_agg(regexp_replace(lower(report),'[^a-z0-9]','','g'), jsonb_build_object('rows',n,'files',fl,'period',pr))
                   from (select report, sum(rows_n) n, count(*) fl, string_agg(coalesce(period,'all'),', ' order by period) pr from sm_report_files where report not like 'settings:%' group by report) x),
      'jobs_refreshed',(select max(loaded_at) from sm_all_jobs_report),
      'estimators',(select jsonb_agg(distinct estimator order by estimator) from ins_opp, t where estimator is not null and received > t.today-800),
      'branches',(select jsonb_agg(distinct branch order by branch) from ins_opp where branch is not null),
      'service_types',(select jsonb_agg(distinct service_type order by service_type) from ins_opp where service_type is not null),
      'affiliates',(select jsonb_agg(distinct data->>'affiliateName' order by data->>'affiliateName') from sm_opportunities where coalesce(data->>'affiliateName','')<>''),
      'tags',coalesce((select jsonb_agg(distinct tg order by tg) from crm_opportunities c, jsonb_array_elements_text(case when jsonb_typeof(c.extra->'tags')='array' then c.extra->'tags' else '[]'::jsonb end) tg),'[]'::jsonb)
        || '["Piano Move","Repeat Customer","VIP"]'::jsonb)
$f$;
revoke all on function public.ins_meta_build() from public, anon, authenticated;

create or replace function public.ins_meta_refresh() returns void
language plpgsql security definer set search_path = public, extensions as $f$
begin
  insert into ins_meta_cache(id,at,v) values (1, now(), ins_meta_build())
  on conflict (id) do update set at=excluded.at, v=excluded.v;
end $f$;
revoke all on function public.ins_meta_refresh() from public, anon, authenticated;

select public.ins_meta_refresh();
select cron.schedule('insights-meta-refresh', '*/10 * * * *', 'select public.ins_meta_refresh()');

do $mig$
declare s text; i int; j int; tail text := E'|| ''["Piano Move","Repeat Customer","VIP"]''::jsonb);';
begin
  s := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  if position('ins_meta_cache' in s) > 0 then return; end if;
  i := position(E'if action = ''meta'' then\n    return jsonb_build_object(' in s);
  j := position(tail in substr(s, i));
  if i = 0 or j = 0 then raise exception 'meta block not found'; end if;
  s := overlay(s placing
    $p$if action = 'meta' then
    select v into res from ins_meta_cache where id=1 and at > now() - interval '30 minutes';
    if res is null then perform ins_meta_refresh(); select v into res from ins_meta_cache where id=1; end if;
    return res || jsonb_build_object('today', today);$p$
    from i for j - 1 + length(tail));
  execute s;
end $mig$;
