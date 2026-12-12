-- Speed: keep each quote's first "Quote sent to customer" time in a small table, refreshed every 10 minutes from the
-- copied SM activity, instead of looking it up in the 425k-row activity table for every row of ins_opp
-- (reports were hitting the 8 s limit). No trigger on the activity table, so the SM copy jobs are untouched.
create table if not exists public.ins_sent (quote_number int primary key, fs timestamptz not null);
alter table public.ins_sent enable row level security;

create or replace function public.ins_sent_refresh() returns int language sql security definer set search_path to 'public' as $$
  with x as (
    insert into ins_sent (quote_number, fs)
      select quote_number, min(at) from cust_sm_activity
       where body like 'Quote sent to customer%' and quote_number is not null and at is not null group by 1
    on conflict (quote_number) do update set fs = excluded.fs where ins_sent.fs is distinct from excluded.fs
    returning 1)
  select count(*)::int from x
$$;
revoke all on function public.ins_sent_refresh() from public, anon, authenticated;
select public.ins_sent_refresh();

do $$ declare d text := pg_get_viewdef('public.ins_opp'::regclass);
begin
  if position('ins_sent' in d) = 0 and position('LEFT JOIN LATERAL ( SELECT min(a.at) AS fs' in d) > 0 then
    d := substr(d, 1, position('LEFT JOIN LATERAL ( SELECT min(a.at) AS fs' in d) - 1) || 'LEFT JOIN ins_sent qs ON (qs.quote_number = o.quote_number)'
         || substr(d, position('qs ON (true)' in d) + length('qs ON (true)'));
    if position('ins_sent' in d) = 0 then raise exception 'ins_opp text changed; patch not applied'; end if;
    execute 'create or replace view public.ins_opp as ' || d;
  end if;
end $$;

select cron.unschedule('insights-sent-refresh') where exists (select 1 from cron.job where jobname='insights-sent-refresh');
select cron.schedule('insights-sent-refresh', '*/10 * * * *', 'select public.ins_sent_refresh()');
